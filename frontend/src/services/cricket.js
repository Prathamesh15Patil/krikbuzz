// Pure helpers that work from the ball events
export const BUCKETS = ["0-5", "6-10", "11+"];

const bucketOf = (runs) => BUCKETS[runs <= 5 ? 0 : runs <= 10 ? 1 : 2];

// Same rule as the server: 10 for the right bucket, 3 for the one next to it
const pointsFor = (bucket, runs) => {
  const distance = Math.abs(
    BUCKETS.indexOf(bucket) - BUCKETS.indexOf(bucketOf(runs)),
  );
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
};

const SHORT = {
  "Royal Challengers Bengaluru": "RCB",
  "Mumbai Indians": "MI",
  "Gujarat Titans": "GT",
  "Punjab Kings": "PBKS",
};

export const shortName = (team = "") =>
  SHORT[team] ??
  team
    .split(" ")
    .map((word) => word[0])
    .join("");

export const overLabel = (ball) => `${ball.over - 1}.${ball.ballInOver}`;

// What the ball circle shows, and how it is read out
export const ballMark = (ball) => {
  if (ball.wickets.length) return { text: "W", label: "Wicket", tone: "wicket" };
  if (ball.extras.wides) {
    return { text: "Wd", label: `${ball.runs.total} wide`, tone: "extra" };
  }
  if (ball.extras.noballs) {
    return { text: "Nb", label: `${ball.runs.total} no-ball`, tone: "extra" };
  }
  const { total } = ball.runs;
  if (total === 4 || total === 6) {
    return { text: String(total), label: `${total} runs`, tone: "boundary" };
  }
  return {
    text: total ? String(total) : "•",
    label: `${total} run${total === 1 ? "" : "s"}`,
    tone: "plain",
  };
};

export const oversOf = (balls) => {
  const overs = new Map();
  for (const ball of balls) {
    const key = `${ball.innings}:${ball.over}`;
    if (!overs.has(key)) {
      overs.set(key, {
        key,
        innings: ball.innings,
        over: ball.over,
        runs: 0,
        wickets: 0,
        legal: 0,
      });
    }
    const over = overs.get(key);
    over.runs += ball.runs.total;
    over.wickets += ball.wickets.length;
    if (ball.isLegalDelivery) over.legal += 1;
  }
  return [...overs.values()];
};

// Whether the open round can still be predicted
export const isRoundOpen = (round, balls) =>
  Boolean(round) &&
  // A later innings means the over was never bowled, as after an all out
  !balls.some(
    (ball) =>
      ball.innings > round.innings ||
      (ball.innings === round.innings && ball.over >= round.over),
  );

export const predictionResult = (prediction, balls, match) => {
  const last = balls.at(-1);
  const over = oversOf(balls).find(
    (item) =>
      item.innings === prediction.innings && item.over === prediction.over,
  );
  const isDone =
    match?.status === "completed" ||
    (last &&
      (last.innings > prediction.innings ||
        (last.innings === prediction.innings && last.over > prediction.over) ||
        over?.legal === 6));

  if (!isDone || !over) return null;
  return { runs: over.runs, points: pointsFor(prediction.bucket, over.runs) };
};

const NOT_BOWLER_WICKET = [
  "run out",
  "retired hurt",
  "retired out",
  "obstructing the field",
];

export const scorecard = (balls) => {
  const batters = new Map();
  const bowlers = new Map();
  const batter = (name) => {
    if (!batters.has(name)) {
      batters.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: null,
      });
    }
    return batters.get(name);
  };

  for (const ball of balls) {
    const striker = batter(ball.batter);
    batter(ball.nonStriker);
    striker.runs += ball.runs.batter;
    if (!ball.extras.wides) striker.balls += 1;
    if (ball.runs.batter === 4) striker.fours += 1;
    if (ball.runs.batter === 6) striker.sixes += 1;

    if (!bowlers.has(ball.bowler)) {
      bowlers.set(ball.bowler, {
        name: ball.bowler,
        legal: 0,
        runs: 0,
        wickets: 0,
      });
    }
    const bowler = bowlers.get(ball.bowler);
    if (ball.isLegalDelivery) bowler.legal += 1;
    const { byes = 0, legbyes = 0, penalty = 0 } = ball.extras;
    bowler.runs += ball.runs.total - byes - legbyes - penalty;

    for (const wicket of ball.wickets) {
      batter(wicket.playerOut).out = wicket.kind;
      if (!NOT_BOWLER_WICKET.includes(wicket.kind)) bowler.wickets += 1;
    }
  }

  return { batters: [...batters.values()], bowlers: [...bowlers.values()] };
};
