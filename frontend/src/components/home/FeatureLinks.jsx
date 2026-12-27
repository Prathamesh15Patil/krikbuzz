import Icon from "../shared/Icon.jsx";

const FEATURES = [
  {
    route: "predict",
    icon: "predict",
    title: "Predict",
    text: "Call the next over",
  },
  {
    route: "leaderboard",
    icon: "rank",
    title: "Rankings",
    text: "See who leads",
  },
  { route: "chat", icon: "chat", title: "Fan chat", text: "Talk it through" },
  { route: "ask", icon: "ask", title: "Ask AI", text: "Facts from the match" },
];

function FeatureLinks() {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {FEATURES.map((feature) => (
        <li key={feature.route}>
          <a href={`#/${feature.route}`} className="card block h-full">
            <Icon name={feature.icon} className="size-6 text-lime" />
            <span className="mt-2 block font-bold">{feature.title}</span>
            <span className="block text-sm text-muted">{feature.text}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export default FeatureLinks;
