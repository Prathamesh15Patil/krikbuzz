const EXTRA_KEYS = ["byes", "legbyes", "wides", "noballs", "penalty"];

// Converts one raw dataset delivery into the application's delivery event.
// seq and ballInOver depend on what is already saved, so the processor adds them.
export const normalizeDelivery = (
  raw,
  { sourceMatchId, innings, battingTeam, sourceOver, deliveryIndex },
) => {
  const sourceEventId = `${innings}:${sourceOver}:${deliveryIndex}`;
  const fail = (reason) => {
    throw new Error(`Delivery ${sourceMatchId} ${sourceEventId}: ${reason}`);
  };

  const sourceExtras = raw.extras ?? {};
  const unknown = Object.keys(sourceExtras).filter(
    (key) => !EXTRA_KEYS.includes(key),
  );
  if (unknown.length) fail(`unknown extras ${unknown.join(", ")}`);

  const { batter, extras: extraRuns, total } = raw.runs;
  if (batter + extraRuns !== total) fail("total is not batter + extras");

  const extras = Object.fromEntries(
    EXTRA_KEYS.map((key) => [key, sourceExtras[key] ?? 0]),
  );
  const extrasSum = Object.values(extras).reduce((sum, n) => sum + n, 0);
  if (extrasSum !== extraRuns) fail("extras do not add up to runs.extras");

  return {
    sourceMatchId,
    sourceEventId,
    innings,
    battingTeam,
    over: sourceOver + 1,
    actualDelivery: raw.actual_delivery,
    batter: raw.batter,
    bowler: raw.bowler,
    nonStriker: raw.non_striker,
    runs: { batter, extras: extraRuns, total },
    extras,
    wickets: (raw.wickets ?? []).map((wicket) => ({
      playerOut: wicket.player_out,
      kind: wicket.kind,
      fielders: (wicket.fielders ?? []).map((fielder) => fielder.name),
    })),
    isLegalDelivery: !("wides" in sourceExtras || "noballs" in sourceExtras),
  };
};
