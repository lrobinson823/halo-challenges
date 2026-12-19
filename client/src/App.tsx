import { Navigate, Route, Routes, useLocation } from "react-router";
import { useMe } from "./api/auth";
import { RequireSignIn } from "./components/require-sign-in";
import { SiteHeader } from "./components/site-header";
import AdminPage from "./pages/admin-page";
import ChallengeDetailPage from "./pages/challenge-detail-page";
import ChallengesPage from "./pages/challenges-page";
import FriendsPage from "./pages/friends-page";
import LeaderboardPage from "./pages/leaderboard-page";
import HomePage from "./pages/home-page";
import NewChallengePage from "./pages/new-challenge-page";
import PlayerPage from "./pages/player-page";
import SignInErrorPage from "./pages/sign-in-error-page";

// Every URL in the app and the page it shows.
function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <Routes>
        {/* Public */}
        <Route path="/" element={<HomePage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/sign-in-error" element={<SignInErrorPage />} />

        {/* Signed-in players only */}
        <Route element={<RequireSignIn />}>
          <Route path="/dailies" element={<Navigate to="/challenges?tab=daily" replace />} />
          <Route path="/friends" element={<FriendsPage />} />
          <Route path="/challenges" element={<ChallengesPage />} />
          <Route path="/challenges/new" element={<NewChallengePage />} />
          <Route path="/challenges/:id" element={<ChallengeDetailPage />} />
          <Route path="/players/:xuid" element={<PlayerPage />} />
          <Route path="/me" element={<MyProfileRedirect />} />
        </Route>

        {/* Admins only */}
        <Route element={<RequireSignIn admin />}>
          <Route path="/admin" element={<AdminPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default App;

// /me -> your own profile (keeps ?tab=…, e.g. /me?tab=achievements).
function MyProfileRedirect() {
  const { data: me } = useMe();
  const { search, hash } = useLocation();
  return me ? <Navigate to={`/players/${me.xuid}${search}${hash}`} replace /> : null;
}
