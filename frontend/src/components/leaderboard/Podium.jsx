import Icon from "../shared/Icon.jsx";

// Second, first, third, as on a podium
const PLACES = [
  { index: 1, box: "pt-3 pb-3 bg-surface", icon: "text-slate-300" },
  { index: 0, box: "pt-6 pb-4 bg-lime/15 border-lime/50", icon: "text-yellow-300" },
  { index: 2, box: "pt-2 pb-2 bg-surface", icon: "text-orange-400" },
];

function Podium({ rows }) {
  return (
    <ol className="grid grid-cols-3 items-end gap-2">
      {PLACES.map(({ index, box, icon }) => {
        const row = rows[index];
        if (!row) return <li key={index} />;

        return (
          <li
            key={row.userId}
            className={`rounded-2xl border border-line px-1 text-center ${box}`}
          >
            <Icon name="rank" className={`mx-auto size-7 ${icon}`} />
            <p className="text-xs text-muted">Rank {row.rank}</p>
            <p className="truncate text-sm font-bold">{row.name}</p>
            <p className="text-sm tabular-nums">{row.points} pts</p>
            {row.simulated && (
              <p className="text-[11px] text-muted">Simulated</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default Podium;
