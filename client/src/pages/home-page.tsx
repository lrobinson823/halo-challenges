import { Link } from "react-router";
import {
  BET_EXPLANATION,
  FORMATS,
  POINTS_STAKE_EXPLANATION,
  ROTATION_LAYOUT,
  ROTATION_POINTS,
  STATS,
  type Format,
} from "../../../shared/challenge-rules";
import { loginUrl, useMe } from "../api/auth";
import { LeaderboardTable } from "../components/leaderboard-table";
import { MedalIcon } from "../components/medal-icon";
import type { Leaderboard } from "../types";
import { Logo } from "../components/logo";

// The landing page: what Halo Challenges is and how it works, section by
// section. Public: signed-out visitors see "Sign in", signed-in players get
// shortcuts into the app instead.

const primaryButton =
  "inline-flex items-center justify-center rounded-md bg-green-600 px-5 py-2.5 font-medium text-white hover:bg-green-700";
const secondaryButton =
  "inline-flex items-center justify-center rounded-md border border-zinc-300 px-5 py-2.5 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900";

export default function HomePage() {
  return (
    <main className="flex flex-col">
      <Hero />
      <HowItWorks />
      <OneVsOne />
      <DailiesAndWeeklies />
      <TopPlayers />
      <Stakes />
      <FairPlay />
      <Faq />
      <FinalCta />
      <Footer />
    </main>
  );
}

// The main call to action: sign in, or jump into the app if already signed in.
function MainCta() {
  const { data: me, isPending } = useMe();
  if (isPending) return <div className="h-11" />;
  return me ? (
    <Link to="/challenges/new" className={primaryButton}>
      Send a challenge
    </Link>
  ) : (
    // A plain <a>, not <Link>: sign-in leaves the app for Microsoft's page.
    <a href={loginUrl()} className={primaryButton}>
      Sign in with Xbox
    </a>
  );
}

// ---------------------------------------------------------------------------
// Layout helpers: every section shares the same width, spacing and heading.

function Section(props: { id?: string; tinted?: boolean; children: React.ReactNode }) {
  return (
    <section
      id={props.id}
      // scroll-mt: leave room above the heading when jumping here from a link.
      className={`scroll-mt-6 px-6 py-20 ${props.tinted ? "bg-zinc-50 dark:bg-zinc-900/40" : ""}`}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-10">{props.children}</div>
    </section>
  );
}

function SectionHeading(props: { eyebrow: string; title: string; intro?: string }) {
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <span className="text-sm font-semibold tracking-wide text-green-700 uppercase dark:text-green-500">{props.eyebrow}</span>
      <h2 className="text-3xl font-bold tracking-tight">{props.title}</h2>
      {props.intro && <p className="text-zinc-600 dark:text-zinc-400">{props.intro}</p>}
    </div>
  );
}

function Card(props: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 ${props.className ?? ""}`}>
      {props.children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Hero

function Hero() {
  return (
    <section className="px-6 pt-16 pb-20">
      <div className="mx-auto grid max-w-5xl items-center gap-12 md:grid-cols-2">
        <div className="flex flex-col gap-6">
          <span className="w-fit rounded-full bg-green-600/10 px-3 py-1 text-sm font-medium text-green-700 dark:text-green-400">
            For Halo Infinite players
          </span>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Challenge your friends. Let the match data decide.</h1>
          <p className="text-lg text-zinc-600 dark:text-zinc-400">
            Send a 1v1 challenge, like "first to 50 kills" or "most Killing Sprees over 5 matches", then just play
            matchmaking. Every match is checked against your real Halo stats, so nobody has to take anyone's word for it.
          </p>
          <div className="flex flex-wrap gap-3">
            <MainCta />
            <a href="#how-it-works" className={secondaryButton}>
              How it works
            </a>
          </div>
          <p className="text-sm text-zinc-500">Free. Sign in with your Xbox account; we never see or store your password.</p>
        </div>
        <HeroPreview />
      </div>
    </section>
  );
}

// A static picture of a challenge in progress, built from the same pieces as
// the real page. The gamertags are made up.
function HeroPreview() {
  const rows = [
    { name: "RedViper", value: 4, leading: true },
    { name: "BlueFalcon", value: 2, leading: false },
  ];
  return (
    <div aria-hidden className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl shadow-zinc-200/60 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none">
      <div className="flex items-center gap-3">
        <MedalIcon spriteIndex={1} name="Killing Spree" size={48} />
        <div className="flex flex-col">
          <span className="font-semibold">First to 5× Killing Spree</span>
          <span className="text-sm text-zinc-500">Ranked only · ends in 4 days</span>
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-4">
        {rows.map((r) => (
          <div key={r.name} className="flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{r.name}</span>
              <span>{r.value} / 5</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className={`h-full rounded-full ${r.leading ? "bg-green-500" : "bg-sky-500"}`} style={{ width: `${(r.value / 5) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-col gap-1.5 border-t border-zinc-100 pt-4 text-xs text-zinc-500 dark:border-zinc-800">
        <span>Match 3 · Win · 18 / 9 / 4 · +2 → 4</span>
        <span>Match 2 · Loss · 11 / 12 / 6 · +1 → 2</span>
        <span>Match 1 · Win · 14 / 8 / 3 · +1 → 1</span>
      </div>
      <div className="mt-5 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-sm dark:bg-emerald-950/40">
        <span className="font-medium">🎯 1,000 pts in the pot</span>
        <span className="text-emerald-700 dark:text-emerald-400">winner takes all</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. How it works

function HowItWorks() {
  const steps = [
    {
      title: "Sign in with Xbox",
      text: "Use the Microsoft account you play Halo with. Your Xbox profile is your account here: no new password to make.",
    },
    {
      title: "Add your friends",
      text: "Find friends by gamertag and send a request. You can only challenge people who have accepted.",
    },
    {
      title: "Send a challenge",
      text: "Pick a format, a stat or medal, a target and a deadline. Add a points stake or a side bet if you like.",
    },
    {
      title: "Play and watch it update",
      text: "Play matchmaking as usual. Each match you finish counts toward the goal, with a full match-by-match breakdown.",
    },
  ];
  return (
    <Section id="how-it-works" tinted>
      <SectionHeading eyebrow="How it works" title="From sign-in to bragging rights in four steps" />
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title}>
            <Card className="h-full">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-600 text-sm font-bold text-white">{i + 1}</span>
              <h3 className="mt-2 font-semibold">{s.title}</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.text}</p>
            </Card>
          </li>
        ))}
      </ol>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 3. 1v1 challenges

function OneVsOne() {
  // A few medals you can build a challenge around (positions in Halo's medal sheet).
  const medals = [
    { name: "Killing Spree", sprite: 1 },
    { name: "Killing Frenzy", sprite: 2 },
    { name: "Double Kill", sprite: 64 },
    { name: "Triple Kill", sprite: 65 },
    { name: "Overkill", sprite: 66 },
    { name: "Stick", sprite: 98 },
    { name: "Back Smack", sprite: 100 },
    { name: "Snipe", sprite: 103 },
    { name: "Perfect", sprite: 113 },
    { name: "No Scope", sprite: 119 },
  ];
  return (
    <Section id="challenges">
      <SectionHeading
        eyebrow="1v1 challenges"
        title="Three ways to settle it"
        intro="Every challenge is you against one friend, measured on the same stat or medal, over the same stretch of time."
      />
      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(FORMATS) as Format[]).map((f) => (
          <Card key={f}>
            <h3 className="font-semibold">{FORMATS[f].label}</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{FORMATS[f].help}</p>
            <p className="mt-auto pt-2 text-sm font-medium">e.g. {FORMATS[f].example}</p>
          </Card>
        ))}
      </div>
      <div className="grid items-center gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h3 className="text-xl font-semibold">Pick any stat, or any medal</h3>
          <p className="text-zinc-600 dark:text-zinc-400">
            Choose from {Object.keys(STATS).length} general stats (
            {Object.values(STATS)
              .slice(0, 4)
              .map((s) => s.label.toLowerCase())
              .join(", ")}{" "}
            and more) or any medal Halo awards, from Killing Spree to Perfect. When you pick a medal, the form tells
            you exactly how to earn it.
          </p>
          <p className="text-zinc-600 dark:text-zinc-400">
            Narrow it to ranked or social playlists, and give it a deadline of 1 to 30 days.
          </p>
        </div>
        <div aria-hidden className="grid grid-cols-5 gap-3 justify-self-center">
          {medals.map((m) => (
            <MedalIcon key={m.name} spriteIndex={m.sprite} name={m.name} size={52} />
          ))}
        </div>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 4. Dailies & weeklies

function DailiesAndWeeklies() {
  const sets = [
    { label: "Daily", period: "daily" as const, resets: "Every day at 18:00 UTC", example: "Get 30 kills · Play 4 matches · Earn 3 Double Kills" },
    { label: "Weekly", period: "weekly" as const, resets: "Tuesdays at 18:00 UTC", example: "Win 5 ranked matches · Get 100 headshot kills · …" },
  ];
  return (
    <Section id="dailies" tinted>
      <SectionHeading
        eyebrow="Dailies & weeklies"
        title="Earn points just by playing"
        intro="A fresh set of challenges every day and every week, the same for every player. Finish one in matchmaking, claim it, and the points are yours."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {sets.map((s) => {
          const layout = ROTATION_LAYOUT[s.period];
          const points = ROTATION_POINTS[s.period];
          return (
            <Card key={s.label}>
              <div className="flex items-baseline justify-between">
                <h3 className="text-xl font-semibold">{s.label}</h3>
                <span className="text-sm text-zinc-500">{s.resets}</span>
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {layout.length} challenges: easy {points.easy}, medium {points.medium}, hard {points.hard} points
              </p>
              <p className="text-sm">{s.example}</p>
            </Card>
          );
        })}
      </div>
      <p className="text-sm text-zinc-500">
        Claim before the set resets. Only matchmade games played since the reset count, and the server re-checks your
        matches before paying out.
      </p>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Leaderboard preview: the live top 5, straight from the real leaderboard.

// Made-up players for the landing page preview (labelled as a sample), so
// the section looks alive before there are real players to show.
const SAMPLE_BOARD: Leaderboard = {
  by: "points",
  entries: [
    { rank: 1, xuid: "sample-1", gamertag: "RedViper", gamerpicUrl: null, value: 48_250, points: 48_250, wins: 37 },
    { rank: 2, xuid: "sample-2", gamertag: "SilentCarbine", gamerpicUrl: null, value: 41_900, points: 41_900, wins: 29 },
    { rank: 3, xuid: "sample-3", gamertag: "BlueFalcon", gamerpicUrl: null, value: 36_475, points: 36_475, wins: 31 },
    { rank: 4, xuid: "sample-4", gamertag: "Zer0 Gravity", gamerpicUrl: null, value: 28_100, points: 28_100, wins: 18 },
    { rank: 5, xuid: "sample-5", gamertag: "WarthogWendy", gamerpicUrl: null, value: 22_640, points: 22_640, wins: 22 },
  ],
  me: null,
  total: 5,
};

function TopPlayers() {
  return (
    <Section id="leaderboard">
      <div className="grid items-center gap-10 md:grid-cols-2">
        <div className="flex flex-col gap-6">
          <SectionHeading
            eyebrow="Leaderboard"
            title="Climb the board"
            intro="Every point you claim from dailies and weeklies, and every points stake you win, counts toward your spot on the leaderboard. Check how you stack up against everyone, or just your friends."
          />
          <div>
            <Link to="/leaderboard" className={secondaryButton}>
              See the full leaderboard
            </Link>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <LeaderboardTable board={SAMPLE_BOARD} compact linkPlayers={false} />
          <p className="text-right text-xs text-zinc-500">Sample leaderboard</p>
        </div>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 5. Stakes

function Stakes() {
  return (
    <Section id="stakes" tinted>
      <SectionHeading
        eyebrow="Raise the stakes"
        title="Put something on it"
        intro="Every challenge can stand on its own, or you can add a stake. There are two kinds, and they work very differently."
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-emerald-300 dark:border-emerald-900">
          <span className="text-2xl">🎯</span>
          <h3 className="text-xl font-semibold">Points stakes</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{POINTS_STAKE_EXPLANATION}</p>
        </Card>
        <Card className="border-amber-300 dark:border-amber-900">
          <span className="text-2xl">💵</span>
          <h3 className="text-xl font-semibold">Cash side bets</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{BET_EXPLANATION}</p>
        </Card>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 6. Fair play

function FairPlay() {
  const points = [
    {
      title: "Real match data",
      text: "Results come from Halo Infinite's official match records, the same stats you see after a game.",
    },
    {
      title: "Matchmaking only",
      text: "Custom games and bot matches never count, so nobody can farm a challenge in a private lobby.",
    },
    {
      title: "Every match shown",
      text: "Each challenge lists the matches that counted and what each one added, so you can see exactly how it was won.",
    },
    {
      title: "Checked on the server",
      text: "Progress and claims are worked out by our server from Halo's data, never trusted from someone's browser.",
    },
  ];
  return (
    <Section id="fair-play">
      <SectionHeading eyebrow="Fair play" title="Nobody has to take anyone's word for it" />
      <div className="grid gap-4 sm:grid-cols-2">
        {points.map((p) => (
          <Card key={p.title}>
            <h3 className="font-semibold">{p.title}</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{p.text}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 7. FAQ

function Faq() {
  const questions = [
    {
      q: "Is it free?",
      a: "Yes. Points are earned by playing and can't be bought or cashed out.",
    },
    {
      q: "Do you store my Microsoft password?",
      a: "No. You sign in on Microsoft's own page. We only learn your gamertag and Xbox ID, and we don't keep your Microsoft sign-in after that.",
    },
    {
      q: "Do I need to install anything?",
      a: "No. Play Halo Infinite as you normally do; matches appear here a few minutes after they end.",
    },
    {
      q: "Which matches count?",
      a: "Matchmade games you play after a challenge is accepted and before its deadline. You can limit a challenge to ranked or social playlists.",
    },
    {
      q: "Does the app handle money?",
      a: "Never. Cash side bets are only a record of what you and your friend agreed; settling up is between you.",
    },
    {
      q: "Can I challenge someone who isn't my friend?",
      a: "No. Both players need an account here and have to be friends first.",
    },
  ];
  return (
    <Section id="faq" tinted>
      <SectionHeading eyebrow="FAQ" title="Questions" />
      <div className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {questions.map((item) => (
          // <details> opens and closes on its own: no state, works with the keyboard.
          <details key={item.q} className="group px-6 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
              {item.q}
              <span aria-hidden className="text-zinc-400 transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{item.a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 8. Final call to action, 9. footer

function FinalCta() {
  return (
    <section className="px-6 pb-20">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-5 rounded-2xl bg-green-600 px-6 py-14 text-center text-white">
        <h2 className="text-3xl font-bold tracking-tight">Ready to prove it?</h2>
        <p className="max-w-xl text-green-50">Sign in, add a friend, and send your first challenge. Your next match could be the one that settles it.</p>
        <FinalCtaButton />
      </div>
    </section>
  );
}

// White button on the green panel.
function FinalCtaButton() {
  const { data: me, isPending } = useMe();
  const style = "rounded-md bg-white px-5 py-2.5 font-medium text-green-700 hover:bg-green-50";
  if (isPending) return <div className="h-11" />;
  return me ? (
    <Link to="/friends" className={style}>
      Find friends to challenge
    </Link>
  ) : (
    <a href={loginUrl()} className={style}>
      Sign in with Xbox
    </a>
  );
}

function Footer() {
  return (
    <footer className="border-t border-zinc-200 px-6 py-8 text-sm text-zinc-500 dark:border-zinc-800">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:justify-between">
        <span className="text-zinc-700 dark:text-zinc-300">
          <Logo size={22} />
        </span>
        <span>
          A fan-made site. Not affiliated with or endorsed by Microsoft or Halo Studios. Halo is a trademark of Microsoft.
        </span>
      </div>
    </footer>
  );
}
