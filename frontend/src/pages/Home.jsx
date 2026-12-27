import FeatureLinks from "../components/home/FeatureLinks.jsx";
import Icon from "../components/shared/Icon.jsx";
import MatchGate from "../components/shared/MatchGate.jsx";
import PageTitle from "../components/shared/PageTitle.jsx";
import ScoreHero from "../components/shared/ScoreHero.jsx";

function Home() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageTitle>
        Live cricket, <span className="text-lime">smarter</span>
      </PageTitle>
      <MatchGate>
        <ScoreHero>
          <a
            href="#/match"
            className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-lime font-bold text-ink"
          >
            Open Match Centre
            <Icon name="arrow" />
          </a>
        </ScoreHero>
      </MatchGate>
      <FeatureLinks />
    </div>
  );
}

export default Home;
