import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Bookmark,
  BookOpen,
  Camera,
  ChartNoAxesColumn,
  ChefHat,
  CircleHelp,
  ImagePlus,
  Plus,
  Refrigerator,
  Repeat2,
  ShoppingBasket,
  Trash2,
  X,
} from "lucide-react";
import { useLocalization } from "../../contexts/LocalizationContext/useLocalization";
import { shoppingDatabase } from "../../db/database";
import { createUuid, formatShoppingItem } from "../../lib/format";
import { useShoppingStore } from "../../store/useShoppingStore";
import { askAssistant, endpoint, getSessionPassword, requiresPassword } from "./client";
import { summarizeMonth } from "./history";
import { labels } from "./labels";
import { prepareImage, type Attachment } from "./media";
import { tasks, type ChatEntry, type Task } from "./model";
import { Insights } from "./Insights";
import { Review, type ReviewActions } from "./Review";
import { VoiceRecorder } from "./VoiceRecorder";
import "./assistant.css";

const pageSize = 8;

const icons = {
  shopping: ShoppingBasket,
  cook: ChefHat,
  offers: Camera,
  fridge: Refrigerator,
  recipe: BookOpen,
  swap: Repeat2,
  insights: ChartNoAxesColumn,
  missing: CircleHelp,
};

export default function Assistant({ initialTask, ...actions }: ReviewActions & { initialTask: Task }) {
  const { language } = useLocalization();
  const copy = labels[language];
  const events = useShoppingStore((state) => state.purchaseEvents);
  const pantry = useShoppingStore((state) => state.pantryItems);
  const [task, setTask] = useState(initialTask);
  const [target, setTarget] = useState(actions.target);
  const [month, setMonth] = useState(() => new Date());
  const summaries = useMemo(
    () =>
      task === "insights"
        ? [0, 1, 2].map((offset) =>
            summarizeMonth(events, new Date(month.getFullYear(), month.getMonth() - offset, 1)),
          )
        : [],
    [events, month, task],
  );
  const [password, setPassword] = useState(getSessionPassword);
  const [question, setQuestion] = useState("");
  const [media, setMedia] = useState<Attachment>();
  const [saveImage, setSaveImage] = useState(true);
  const [includeList, setIncludeList] = useState(initialTask === "missing" || initialTask === "cook");
  const [includeSummary, setIncludeSummary] = useState(true);
  const [previous, setPrevious] = useState<ChatEntry[]>([]);
  const [entry, setEntry] = useState<ChatEntry>();
  const [library, setLibrary] = useState<ChatEntry[]>();
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const currentRequest = useRef<AbortController | null>(null);
  const busy = pending || recording || preparing;
  const photo = media?.mimeType === "image/jpeg" ? "data:image/jpeg;base64," + media.data : undefined;
  const needsPhoto = !entry && (task === "fridge" || task === "offers") && !photo;
  const canSend =
    !busy &&
    (!requiresPassword || Boolean(password.trim())) &&
    !needsPhoto &&
    Boolean(endpoint) &&
    Boolean(question.trim() || media || target || task === "missing" || task === "insights");

  useEffect(() => () => currentRequest.current?.abort(), []);

  const start = (next: Task) => {
    setPrevious([]);
    setEntry(undefined);
    setQuestion("");
    setMedia(undefined);
    setTarget(undefined);
    setLibrary(undefined);
    setTask(next);
    setIncludeList(next === "cook" || next === "missing");
    setError("");
  };

  const attach = async (file: File) => {
    if (busy) return;
    setPreparing(true);
    setError("");
    try {
      setMedia(await prepareImage(file));
    } catch {
      setError(copy.mediaError);
    } finally {
      setPreparing(false);
    }
  };

  const openLibrary = async (nextPage = 0) => {
    setPreparing(true);
    setError("");
    try {
      const records = await shoppingDatabase.chats
        .orderBy("createdAt")
        .reverse()
        .offset(nextPage * pageSize)
        .limit(pageSize + 1)
        .toArray();
      setLibrary(records);
      setPage(nextPage);
      window.scrollTo(0, 0);
    } catch {
      setError(copy.storage);
    } finally {
      setPreparing(false);
    }
  };

  const save = async (record: ChatEntry) => {
    try {
      await shoppingDatabase.chats.put({ ...record, favorite: true });
      setEntry({ ...record, favorite: true });
    } catch {
      setError(copy.storage);
    }
  };

  const remove = async (record: ChatEntry) => {
    if (!window.confirm(copy.remove + " “" + record.answer.title + "”?")) return;
    try {
      await shoppingDatabase.chats.delete(record.id);
      await openLibrary(page > 0 && library?.length === 1 ? page - 1 : page);
      if (record.id === entry?.id) setEntry(undefined);
    } catch {
      setError(copy.storage);
    }
  };

  const send = async () => {
    if (!canSend || currentRequest.current) return;
    if (!navigator.onLine) {
      setError(copy.offline);
      return;
    }
    const controller = new AbortController();
    currentRequest.current = controller;
    const timer = window.setTimeout(() => controller.abort("timeout"), 55000);
    setPending(true);
    setError("");
    try {
      const context = JSON.stringify({
        previous: entry ? { question: entry.question, answer: entry.answer } : undefined,
        replace: target ? formatShoppingItem(target, language) : undefined,
        list: includeList
          ? actions.items
              .filter((item) => !item.isBought)
              .slice(0, 80)
              .map((item) => formatShoppingItem(item, language))
          : undefined,
        pantry: includeList ? pantry.slice(0, 100).map((item) => item.name) : undefined,
        summaries: task === "insights" && includeSummary ? summaries : undefined,
      });
      const answer = await askAssistant(
        {
          task,
          language,
          question: question.trim() || (media ? "" : (target?.name ?? copy.examples[task])),
          context,
          media,
        },
        password,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const record: ChatEntry = {
        id: createUuid(),
        createdAt: Date.now(),
        task,
        question: question.trim() || target?.name || copy.tasks[task],
        answer,
        image: photo,
        favorite: false,
      };
      if (entry) setPrevious((history) => [...history.slice(-4), entry]);
      setEntry(record);
      setQuestion("");
      setMedia(undefined);
      if (photo && saveImage) await save(record);
      window.scrollTo(0, 0);
    } catch (reason) {
      if (controller.signal.aborted && controller.signal.reason !== "timeout") return;
      messageInput.current?.scrollIntoView({ block: "center" });
      const code = reason instanceof Error ? reason.message : "";
      const messages: Record<string, string> = {
        "401": copy.denied,
        "429": copy.quota,
        "503": copy.setup,
      };
      setError(messages[code] ?? copy.error);
    } finally {
      window.clearTimeout(timer);
      currentRequest.current = null;
      setPending(false);
    }
  };

  const refine = (text: string, next = task) => {
    setTask(next);
    setQuestion(text);
    messageInput.current?.focus();
  };

  return (
    <div className="secondary-screen assistant">
      <header className="page-title-row">
        <h1 className="page-title">{library ? copy.library : copy.title}</h1>
        <button
          className="small-button"
          disabled={busy}
          onClick={() => (library ? setLibrary(undefined) : void openLibrary())}
        >
          {library ? <X size={17} /> : <Bookmark size={17} />}
          {library ? copy.cancel : copy.library}
        </button>
      </header>
      {library && error && (
        <p role="alert" className="assistant-error">
          {error}
        </p>
      )}
      {library ? (
        <section className="panel assistant-library">
          {!library.length && <p>{copy.noSaved}</p>}
          {library.slice(0, pageSize).map((record) => (
            <div key={record.id}>
              <button
                onClick={() => {
                  start(record.task);
                  setEntry(record);
                }}
              >
                {record.image && <img src={record.image} alt="" loading="lazy" />}
                <span>
                  <strong>{record.answer.title}</strong>
                  <small>
                    {copy.tasks[record.task]} · {new Date(record.createdAt).toLocaleDateString(language)}
                  </small>
                </span>
              </button>
              <button
                className="icon-button"
                aria-label={copy.remove + " " + record.answer.title}
                onClick={() => void remove(record)}
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
          {(page > 0 || library.length > pageSize) && (
            <footer className="assistant-follow">
              <button disabled={busy || page === 0} onClick={() => void openLibrary(page - 1)}>
                {copy.newer}
              </button>
              <button
                disabled={busy || library.length <= pageSize}
                onClick={() => void openLibrary(page + 1)}
              >
                {copy.older}
              </button>
            </footer>
          )}
        </section>
      ) : (
        <>
          {!entry && !target && (
            <section className="assistant-tasks" aria-label={copy.intro}>
              {tasks.map((option) => {
                const Icon = icons[option];
                return (
                  <button
                    key={option}
                    disabled={
                      busy ||
                      (media?.mimeType === "audio/wav" && (option === "fridge" || option === "offers"))
                    }
                    aria-pressed={task === option}
                    onClick={() => {
                      setTask(option);
                      setIncludeList(option === "cook" || option === "missing");
                      setError("");
                    }}
                  >
                    <Icon size={19} />
                    {copy.tasks[option]}
                  </button>
                );
              })}
            </section>
          )}
          {target && (
            <div className="assistant-target">
              <strong>
                {copy.tasks.swap} · {formatShoppingItem(target, language)}
              </strong>
              <button
                className="icon-button"
                disabled={busy}
                aria-label={copy.cancel}
                onClick={() => start("shopping")}
              >
                <X size={18} />
              </button>
            </div>
          )}
          {previous.map((record) => (
            <details key={record.id} className="assistant-previous">
              <summary>{record.answer.title}</summary>
              <p>{record.question}</p>
              <p>{record.answer.message}</p>
              <p>
                {record.answer.products
                  .map((product) => formatShoppingItem(product, language))
                  .join(", ")}
              </p>
            </details>
          ))}
          {entry && (
            <article className="panel assistant-answer">
              <header>
                <span>{entry.question}</span>
                <button
                  className="small-button"
                  disabled={entry.favorite || busy}
                  onClick={() => void save(entry)}
                >
                  <Bookmark size={16} />
                  {entry.favorite ? copy.saved : copy.save}
                </button>
              </header>
              {entry.image && (
                <>
                  <button
                    className="assistant-photo"
                    aria-label={copy.expand}
                    onClick={() => viewer.current?.showModal()}
                  >
                    <img src={entry.image} alt={entry.answer.title} />
                  </button>
                  <dialog ref={viewer} className="assistant-viewer">
                    <button
                      className="icon-button"
                      aria-label={copy.cancel}
                      onClick={() => viewer.current?.close()}
                    >
                      <X size={20} />
                    </button>
                    <img src={entry.image} alt={entry.answer.title} />
                  </dialog>
                </>
              )}
              <h2>{entry.answer.title}</h2>
              <p>{entry.answer.message}</p>
              <Review
                key={entry.id}
                entry={entry}
                {...actions}
                target={target}
                onReplace={async (original, product) => {
                  await actions.onReplace(original, product);
                  setTarget(undefined);
                }}
              />
              <div className="assistant-follow">
                {(task === "cook" || task === "recipe") && (
                  <>
                    <button disabled={busy} onClick={() => refine(copy.half)}>
                      {copy.half}
                    </button>
                    <button disabled={busy} onClick={() => refine(copy.double)}>
                      {copy.double}
                    </button>
                  </>
                )}
                {task === "fridge" && (
                  <button disabled={busy} onClick={() => refine(copy.cookWith, "cook")}>
                    {copy.cookWith}
                  </button>
                )}
                <button disabled={busy} onClick={() => refine(copy.more)}>
                  {copy.more}
                </button>
              </div>
            </article>
          )}
          {task === "insights" && <Insights summary={summaries[0]} month={month} onChange={setMonth} />}
          <form
            className="panel assistant-form"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            {media && (
              <div className="assistant-attachment">
                {photo ? (
                  <>
                    <img src={photo} alt={copy.image} />
                    <label>
                      <input
                        type="checkbox"
                        checked={saveImage}
                        onChange={(event) => setSaveImage(event.target.checked)}
                      />
                      {copy.saveImage}
                    </label>
                  </>
                ) : (
                  <audio aria-label={copy.audio} controls src={"data:audio/wav;base64," + media.data} />
                )}
                <button
                  className="icon-button"
                  type="button"
                  aria-label={copy.remove}
                  disabled={busy}
                  onClick={() => setMedia(undefined)}
                >
                  <X size={18} />
                </button>
              </div>
            )}
            <textarea
              ref={messageInput}
              aria-label={copy.prompt}
              rows={3}
              maxLength={3000}
              disabled={busy}
              placeholder={entry ? copy.follow : copy.examples[task]}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onPaste={(event) => {
                const file = Array.from(event.clipboardData.files).find((item) =>
                  item.type.startsWith("image/"),
                );
                if (file) {
                  event.preventDefault();
                  void attach(file);
                }
              }}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  (event.ctrlKey || event.metaKey)
                ) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            {recording && <small role="status">{copy.recording}</small>}
            <div className="assistant-tools">
              <input
                hidden
                ref={fileInput}
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void attach(file);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={copy.image}
                disabled={busy || Boolean(media)}
                onClick={() => fileInput.current?.click()}
              >
                <ImagePlus size={21} />
              </button>
              {!needsPhoto && !media && !pending && !preparing && (
                <VoiceRecorder
                  ukrainian={language === "uk"}
                  onReady={setMedia}
                  onBusy={setRecording}
                  onFailure={() => setError(copy.micError)}
                />
              )}
              {pending ? (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => currentRequest.current?.abort()}
                >
                  {copy.cancel}
                </button>
              ) : (
                <button
                  className="button button-primary"
                  type={needsPhoto ? "button" : "submit"}
                  disabled={needsPhoto ? busy : !canSend}
                  onClick={needsPhoto ? () => fileInput.current?.click() : undefined}
                >
                  {preparing ? copy.wait : needsPhoto ? copy.required : copy.send}
                  {!needsPhoto && <ArrowUp size={18} />}
                </button>
              )}
            </div>
            {error && (
              <p role="alert" className="assistant-error">
                {error}
              </p>
            )}
            {pending && <p role="status">{copy.wait}</p>}
          </form>
          <div className="assistant-privacy">
            {requiresPassword && (
              <input
                type="password"
                className="field-input"
                autoComplete="off"
                placeholder={copy.auth}
                aria-label={copy.auth}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
            {!endpoint && <p>{copy.setup}</p>}
            <label>
              <input
                type="checkbox"
                checked={includeList}
                onChange={(event) => setIncludeList(event.target.checked)}
              />
              {copy.useHome}
            </label>
            {task === "insights" && (
              <label>
                <input
                  type="checkbox"
                  checked={includeSummary}
                  onChange={(event) => setIncludeSummary(event.target.checked)}
                />
                {copy.useHistory}
              </label>
            )}
            <small>{copy.privacy}</small>
          </div>
          {(entry || target) && (
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() => start("shopping")}
            >
              <Plus size={18} />
              {copy.chat}
            </button>
          )}
        </>
      )}
    </div>
  );
}
