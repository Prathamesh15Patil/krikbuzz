function LeaderboardTable({ rows, userId }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <caption className="sr-only">Leaderboard for this match</caption>
      <thead>
        <tr className="text-left text-xs text-muted">
          <th scope="col" className="w-10 px-2 py-2">#</th>
          <th scope="col">Fan</th>
          <th scope="col" className="px-2 text-right">Points</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.userId}
            className={`border-t border-line font-semibold ${row.userId === userId ? "bg-lime/15 text-lime" : ""}`}
          >
            <td className="px-2 py-3">{row.rank}</td>
            <td className="wrap-anywhere">
              {row.name}
              {row.userId === userId && " (you)"}
              {row.simulated && (
                <span className="ml-2 text-[11px] font-normal text-muted">
                  Simulated
                </span>
              )}
            </td>
            <td className="px-2 text-right">{row.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default LeaderboardTable;
