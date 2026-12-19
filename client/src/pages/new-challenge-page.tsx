import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  describeChallenge,
  formatBet,
  formatPoints,
  FORMATS,
  LIMITS,
  PLAYLISTS,
  STATS,
  type ChallengeTerms,
  type Format,
  type PlaylistFilter,
  type StatKey,
} from "../../../shared/challenge-rules";
import { createTestChallenge, lookupGamertag } from "../api/admin";
import { useMe } from "../api/auth";
import { createChallenge } from "../api/challenges";
import { errorMessage } from "../api/client";
import { fetchFriends } from "../api/friends";
import { fetchMedals } from "../api/medals";
import { fetchPoints } from "../api/rotating-challenges";
import { BetExplanation, PointsStakeExplanation } from "../components/bet-notice";
import { MedalIcon } from "../components/medal-icon";
import { DIFFICULTY_STYLES, MEDAL_DIFFICULTIES, MEDAL_TYPES, medalTypeLabel } from "../lib/medal-info";
import { buttonStyles, inputStyles } from "../lib/styles";
import type { Medal, Player } from "../types";
import { Gamerpic } from "../components/gamerpic";

const TYPE_FILTERS = ["all", ...(Object.keys(MEDAL_TYPES) as (keyof typeof MEDAL_TYPES)[])] as const;

export default function NewChallengePage() {
  const friends = useQuery({ queryKey: ["friends"], queryFn: fetchFriends });
  const medals = useQuery({ queryKey: ["medals"], queryFn: fetchMedals, staleTime: Infinity });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-6">
      <h1 className="text-2xl font-semibold">New challenge</h1>
      {friends.isPending || medals.isPending ? (
        <p className="text-zinc-500">Loading…</p>
      ) : friends.data && medals.data ? (
        <ChallengeForm friends={friends.data.friends.map((f) => f.player)} medals={medals.data} />
      ) : (
        <p className="text-red-600">Couldn't load your friends or the medal list.</p>
      )}
    </main>
  );
}

// The challenge creation widget. It reacts to every click (showing/hiding
// fields, filtering medals, live preview). The server re-checks everything
// when it's sent.
function ChallengeForm(props: { friends: Player[]; medals: Medal[] }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data: me } = useMe();

  // Admins can also challenge any Xbox player by exact gamertag, for testing.
  const [opponentMode, setOpponentMode] = useState<"friend" | "anyone">("friend");
  const testing = opponentMode === "anyone";
  const [gamertag, setGamertag] = useState("");
  const [startAt, setStartAt] = useState(""); // "" = start now
  const lookup = useMutation({ mutationFn: () => lookupGamertag(gamertag.trim()) });

  // ?opponent= in the URL preselects a friend (ignored if it isn't one).
  const preselected = props.friends.find((f) => f.id === params.get("opponent"));
  const [opponentId, setOpponentId] = useState(preselected?.id ?? props.friends[0]?.id ?? "");
  const [format, setFormat] = useState<Format>("first_to");
  const [metricKind, setMetricKind] = useState<"stat" | "medal">("stat");
  const [statKey, setStatKey] = useState<StatKey>("kills");
  const [medalId, setMedalId] = useState<number | null>(null);
  const [target, setTarget] = useState(3);
  const [matchCount, setMatchCount] = useState(5);
  const [playlist, setPlaylist] = useState<PlaylistFilter>("any");
  const [durationDays, setDurationDays] = useState(LIMITS.durationDays.default);
  const [hasStake, setHasStake] = useState(false);
  const [betPoints, setBetPoints] = useState(LIMITS.betPoints.default);
  const { data: points } = useQuery({ queryKey: ["points"], queryFn: fetchPoints });
  const balance = points?.balance ?? 0;
  const queryClient = useQueryClient();
  const [hasBet, setHasBet] = useState(false);
  const [betAmount, setBetAmount] = useState(LIMITS.betAmount.default);

  const medal = props.medals.find((m) => m.nameId === medalId) ?? null;
  const metricName = metricKind === "medal" ? (medal?.name ?? "") : STATS[statKey].label;

  const terms: ChallengeTerms = {
    format,
    metricKind,
    metricKey: metricKind === "medal" ? String(medalId ?? "") : statKey,
    target: format === "most_over_matches" ? null : target,
    matchCount: format === "most_over_matches" ? matchCount : null,
    playlist,
    durationDays,
    betAmount: hasBet ? betAmount : null,
    // Test challenges can't hold the opponent's stake (they never accept).
    betPoints: hasStake && !testing ? betPoints : null,
  };
  const hasOpponent = testing ? gamertag.trim().length > 0 : Boolean(opponentId);
  const stakeTooBig = terms.betPoints !== null && terms.betPoints > balance;
  const ready = hasOpponent && (metricKind === "stat" || medal) && !stakeTooBig;
  // What's still missing, for the preview line.
  const missing = !hasOpponent
    ? "Pick an opponent to continue."
    : stakeTooBig
      ? "Not enough points for that stake."
      : "Pick a medal to continue.";

  const create = useMutation({
    mutationFn: () =>
      testing
        ? createTestChallenge({
            ...terms,
            gamertag: gamertag.trim(),
            // The date picker gives local time; send it as an exact moment (UTC).
            startAt: startAt ? new Date(startAt).toISOString() : null,
          })
        : createChallenge({ ...terms, opponentId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["points"] }); // a stake was held
      navigate("/challenges");
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault(); // we send it ourselves, as JSON
    create.mutate();
  }

  if (props.friends.length === 0 && !me?.isAdmin) {
    return <p className="text-zinc-500">Add a friend first. You can only challenge friends.</p>;
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-8">
      <Field label="Opponent">
        {me?.isAdmin && (
          <div className="flex gap-2">
            <Choice selected={!testing} onClick={() => setOpponentMode("friend")}>
              My friends
            </Choice>
            <Choice selected={testing} onClick={() => setOpponentMode("anyone")}>
              Any Xbox player (admin testing)
            </Choice>
          </div>
        )}
        {testing ? (
          <TestOpponent
            gamertag={gamertag}
            onGamertagChange={(value) => {
              setGamertag(value);
              lookup.reset(); // a new gamertag needs a new lookup
            }}
            lookup={lookup}
            startAt={startAt}
            onStartAtChange={setStartAt}
          />
        ) : props.friends.length === 0 ? (
          <p className="text-sm text-zinc-500">You have no friends yet.</p>
        ) : (
          <FriendPicker friends={props.friends} value={opponentId} onChange={setOpponentId} />
        )}
      </Field>

      <Field label="Format">
        <FormatPicker value={format} onChange={setFormat} />
      </Field>

      <Field label="Metric">
        <div className="flex gap-2">
          <Choice selected={metricKind === "stat"} onClick={() => setMetricKind("stat")}>
            General stat
          </Choice>
          <Choice selected={metricKind === "medal"} onClick={() => setMetricKind("medal")}>
            Halo medal
          </Choice>
        </div>
        {metricKind === "stat" ? (
          <select value={statKey} onChange={(e) => setStatKey(e.target.value as StatKey)} className={inputClass}>
            {(Object.keys(STATS) as StatKey[]).map((k) => (
              <option key={k} value={k}>
                {STATS[k].label}
              </option>
            ))}
          </select>
        ) : (
          <MedalPicker medals={props.medals} selected={medal} onSelect={(m) => setMedalId(m.nameId)} />
        )}
      </Field>

      <div className="grid gap-6 sm:grid-cols-3">
        {format === "most_over_matches" ? (
          <Field label="Matches each">
            <NumberInput value={matchCount} onChange={setMatchCount} {...LIMITS.matchCount} />
          </Field>
        ) : (
          <Field label="Target">
            <NumberInput value={target} onChange={setTarget} {...LIMITS.target} />
          </Field>
        )}
        <Field label="Matches that count">
          <select value={playlist} onChange={(e) => setPlaylist(e.target.value as PlaylistFilter)} className={inputClass}>
            {(Object.keys(PLAYLISTS) as PlaylistFilter[]).map((p) => (
              <option key={p} value={p}>
                {PLAYLISTS[p]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Deadline (days)">
          <NumberInput value={durationDays} onChange={setDurationDays} {...LIMITS.durationDays} />
        </Field>
      </div>

      <Field label="Stake points (optional)">
        {testing ? (
          <p className="text-sm text-zinc-500">Not available for test challenges: the opponent never accepts, so their stake can't be held.</p>
        ) : (
          <>
            <label className="flex w-fit items-center gap-2 text-sm">
              <input type="checkbox" checked={hasStake} onChange={(e) => setHasStake(e.target.checked)} />
              Put points on it
            </label>
            {hasStake && (
              <div className="flex flex-wrap items-center gap-2">
                <NumberInput value={betPoints} onChange={setBetPoints} min={LIMITS.betPoints.min} max={LIMITS.betPoints.max} />
                <span className="text-sm text-zinc-500">
                  pts each · you have {formatPoints(balance)} · winner gets {formatPoints(betPoints * 2)}
                </span>
              </div>
            )}
            {stakeTooBig && <p className="text-sm text-red-600">You don&apos;t have enough points for that stake.</p>}
            <PointsStakeExplanation />
          </>
        )}
      </Field>

      <Field label="Cash side bet (optional)">
        <label className="flex w-fit items-center gap-2 text-sm">
          <input type="checkbox" checked={hasBet} onChange={(e) => setHasBet(e.target.checked)} />
          Put money on it
        </label>
        {hasBet && (
          <div className="flex items-center gap-2">
            <span className="text-zinc-500">$</span>
            <NumberInput value={betAmount} onChange={setBetAmount} min={LIMITS.betAmount.min} max={LIMITS.betAmount.max} />
            <span className="text-sm text-zinc-500">whole dollars, up to {formatBet(LIMITS.betAmount.max)}</span>
          </div>
        )}
        <BetExplanation />
      </Field>

      {/* Live preview, using the same wording function the server uses. */}
      <div className="flex items-center gap-3 rounded-lg bg-zinc-100 p-4 dark:bg-zinc-900">
        {metricKind === "medal" && medal && (
          <MedalIcon spriteIndex={medal.spriteIndex} name={medal.name} size={40} />
        )}
        <p className="font-medium">
          {ready ? describeChallenge(terms, metricName) : missing}
          {ready && terms.betPoints !== null && ` · ${formatPoints(terms.betPoints)} staked each`}
          {ready && terms.betAmount !== null && ` · ${formatBet(terms.betAmount)} side bet`}
        </p>
      </div>

      {create.isError && <p className="text-sm text-red-600">{errorMessage(create.error)}</p>}

      <button
        disabled={!ready || create.isPending}
        className="w-fit rounded-md bg-green-600 px-5 py-2.5 font-medium text-white hover:bg-green-700 disabled:opacity-50"
      >
        {create.isPending ? "Sending…" : testing ? "Start test challenge" : "Send challenge"}
      </button>
    </form>
  );
}

// Admin testing: pick an opponent by exact gamertag. Halo can't search
// partial names, so "Check" confirms the exact gamertag exists.
function TestOpponent(props: {
  gamertag: string;
  onGamertagChange: (value: string) => void;
  lookup: { mutate: () => void; isPending: boolean; isSuccess: boolean; isError: boolean; data?: { gamertag: string } };
  startAt: string;
  onStartAtChange: (value: string) => void;
}) {
  const { lookup } = props;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed border-amber-500/60 p-3">
      <div className="flex gap-2">
        <input
          value={props.gamertag}
          onChange={(e) => props.onGamertagChange(e.target.value)}
          placeholder="Exact gamertag"
          className={`${inputClass} flex-1`}
        />
        <button
          type="button" // not "submit": checking mustn't send the form
          className={buttonStyles.secondary}
          disabled={!props.gamertag.trim() || lookup.isPending}
          onClick={() => lookup.mutate()}
        >
          {lookup.isPending ? "Checking…" : "Check"}
        </button>
      </div>
      {lookup.isSuccess && <p className="text-sm text-green-600">Found {lookup.data?.gamertag}</p>}
      {lookup.isError && <p className="text-sm text-red-600">No Xbox player has that gamertag.</p>}
      <label className="flex flex-col gap-1 text-sm">
        <span>Count matches from (optional)</span>
        <input
          type="datetime-local"
          value={props.startAt}
          onChange={(e) => props.onStartAtChange(e.target.value)}
          className={`${inputClass} w-fit`}
        />
        <span className="text-xs text-zinc-500">
          Leave empty to start now. Pick a past date to count matches already played. Test challenges start right
          away: the other player doesn&apos;t need to accept (they may never have signed in).
        </span>
      </label>
    </div>
  );
}

function MedalPicker(props: { medals: Medal[]; selected: Medal | null; onSelect: (m: Medal) => void }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState<(typeof TYPE_FILTERS)[number]>("all");

  // useMemo: only re-filter when the inputs change, not on every render.
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return props.medals.filter(
      (m) =>
        (type === "all" || m.type === type) &&
        (!q || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)),
    );
  }, [props.medals, search, type]);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <div className="flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search medals (e.g. spree, snipe)"
          className={`${inputClass} flex-1`}
        />
        <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className={inputClass}>
          {TYPE_FILTERS.map((t) => (
            <option key={t} value={t}>
              {t === "all" ? "All types" : medalTypeLabel(t)}
            </option>
          ))}
        </select>
      </div>
      {type !== "all" && <p className="text-sm text-zinc-500">{MEDAL_TYPES[type].explain}</p>}

      {/* A scroll box cuts off anything drawn outside its edges, so the
          selected medal's border is drawn INSIDE the button (ring-inset),
          and p-1 keeps the edge tiles off the box's edge. */}
      <div className="grid max-h-72 grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1 overflow-y-auto p-1">
        {shown.map((m) => (
          <button
            type="button" // not "submit": clicking a medal mustn't send the form
            key={m.nameId}
            onClick={() => props.onSelect(m)}
            title={`${m.name}: ${m.description}`}
            aria-pressed={props.selected?.nameId === m.nameId}
            className={`flex flex-col items-center gap-1 rounded-md p-1.5 text-center text-[11px] leading-tight ${
              props.selected?.nameId === m.nameId
                ? "bg-green-600/15 ring-2 ring-inset ring-green-600"
                : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            <MedalIcon spriteIndex={m.spriteIndex} name={m.name} size={40} />
            {m.name}
          </button>
        ))}
        {shown.length === 0 && <p className="col-span-full p-2 text-sm text-zinc-500">No medals match.</p>}
      </div>

      {props.selected && <SelectedMedal medal={props.selected} />}
    </div>
  );
}

// What the chosen medal takes to earn, so both players know the goal.
function SelectedMedal({ medal }: { medal: Medal }) {
  const difficulty = MEDAL_DIFFICULTIES[medal.difficulty as keyof typeof MEDAL_DIFFICULTIES];
  const type = MEDAL_TYPES[medal.type as keyof typeof MEDAL_TYPES];
  return (
    <div className="flex items-start gap-3 rounded-md bg-zinc-100 p-3 dark:bg-zinc-900">
      <MedalIcon spriteIndex={medal.spriteIndex} name={medal.name} size={56} />
      <div className="flex flex-col gap-1 text-sm">
        <span className="flex items-center gap-2">
          <strong className="text-base">{medal.name}</strong>
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${DIFFICULTY_STYLES[medal.difficulty] ?? ""}`}>
            {medal.difficulty}
          </span>
        </span>
        <span>
          <span className="font-medium">How to earn it:</span> {medal.description}
        </span>
        {difficulty && <span className="text-zinc-500">{difficulty.explain}</span>}
        {type && (
          <span className="text-zinc-500">
            {type.label}: {type.explain}
          </span>
        )}
      </div>
    </div>
  );
}

const inputClass = inputStyles;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}

// The three formats as equal cards in a row (stacked on phones). Each shows
// an icon, the rule in one line, and an example, so the difference is clear
// at a glance.
function FormatPicker({ value, onChange }: { value: Format; onChange: (f: Format) => void }) {
  return (
    // role="radiogroup"/"radio": exactly one can be chosen, and screen
    // readers announce it that way.
    <div role="radiogroup" aria-label="Format" className="grid gap-3 sm:grid-cols-3">
      {(Object.keys(FORMATS) as Format[]).map((f) => {
        const selected = value === f;
        return (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(f)}
            className={`relative flex h-full flex-col gap-2 rounded-lg border p-4 text-left transition-colors ${
              selected
                ? "border-green-600 bg-green-600/10 ring-1 ring-inset ring-green-600"
                : "border-zinc-300 hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:border-zinc-600 dark:hover:bg-zinc-900"
            }`}
          >
            {selected && (
              <span aria-hidden className="absolute top-3 right-3 text-sm font-bold text-green-600">
                ✓
              </span>
            )}
            <FormatIcon format={f} selected={selected} />
            <span className="font-semibold">{FORMATS[f].label}</span>
            <span className="text-sm text-zinc-500">{FORMATS[f].help}</span>
            <span className="mt-auto pt-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">e.g. {FORMATS[f].example}</span>
          </button>
        );
      })}
    </div>
  );
}

// Small line icons: a flag (race to a finish), a target (one big match), and
// rising bars (a running total over several matches).
function FormatIcon({ format, selected }: { format: Format; selected: boolean }) {
  const paths: Record<Format, React.ReactNode> = {
    first_to: (
      <>
        <path d="M5 21V4" />
        <path d="M5 4h11l-2 4 2 4H5" />
      </>
    ),
    single_match: (
      <>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="12" cy="12" r="0.5" />
      </>
    ),
    most_over_matches: (
      <>
        <path d="M4 20h16" />
        <path d="M7 16v-3M12 16V9M17 16V5" />
      </>
    ),
  };
  return (
    <span
      className={`flex h-9 w-9 items-center justify-center rounded-md ${
        selected ? "bg-green-600 text-white" : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
      }`}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {paths[format]}
      </svg>
    </span>
  );
}

function Choice(props: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.selected}
      className={`flex flex-col items-start gap-0.5 rounded-md border px-3 py-2 text-left text-sm ${
        props.selected
          ? "border-green-600 bg-green-600/10"
          : "border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
      }`}
    >
      {props.children}
    </button>
  );
}

function NumberInput(props: { value: number; onChange: (n: number) => void; min: number; max: number }) {
  return (
    <input
      type="number"
      min={props.min}
      max={props.max}
      step={1}
      value={props.value}
      onChange={(e) => props.onChange(Number(e.target.value))}
      className={inputClass}
    />
  );
}

// Pick the opponent: one chip per friend with their gamerpic. A native
// <select> can't show pictures, so this is a radio group instead (same
// keyboard behavior: Tab in, arrow keys move between friends).
function FriendPicker(props: { friends: Player[]; value: string; onChange: (id: string) => void }) {
  const { friends, value, onChange } = props;
  const move = (index: number) => onChange(friends[(index + friends.length) % friends.length].id);
  return (
    <div role="radiogroup" aria-label="Opponent" className="flex max-h-60 flex-wrap gap-2 overflow-y-auto p-0.5">
      {friends.map((f, i) => {
        const selected = f.id === value;
        return (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (!value && i === 0) ? 0 : -1}
            onClick={() => onChange(f.id)}
            onKeyDown={(e) => {
              const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
              if (step) {
                e.preventDefault();
                move(i + step);
              }
            }}
            className={`flex items-center gap-2 rounded-full border py-1 pr-3.5 pl-1 text-sm transition-colors ${
              selected
                ? "border-green-600 bg-green-50 font-medium ring-1 ring-green-600 ring-inset dark:bg-green-950/40"
                : "border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
            }`}
          >
            <Gamerpic url={f.gamerpicUrl} gamertag={f.gamertag} size={28} />
            {f.gamertag}
          </button>
        );
      })}
    </div>
  );
}
