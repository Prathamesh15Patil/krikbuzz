// Every figure "Ask the match" may use, calculated here so the model never has to
const NOT_THE_BOWLERS = [
  "run out",
  "retired hurt",
  "retired out",
  "obstructing the field",
];

const toOvers = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

// Everyone tied for the highest value
const leaders = (players, key) => {
  const best = Math.max(0, ...players.map((player) => player[key]));
  return best ? players.filter((player) => player[key] === best) : [];
};

const summariseInnings = (balls, score) => {
  const batters = new Map();
  const bowlers = new Map();
  const overs = new Map();
  const extras = { byes: 0, legbyes: 0, wides: 0, noballs: 0, penalty: 0 };
  const fallOfWickets = [];
  let total = 0;

  const batter = (name) => {
    if (!batters.has(name)) {
      batters.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: "not out",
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
        legalBalls: 0,
        runs: 0,
        wickets: 0,
      });
    }
    const bowler = bowlers.get(ball.bowler);
    if (ball.isLegalDelivery) bowler.legalBalls += 1;
    bowler.runs += ball.runs.batter + ball.extras.wides + ball.extras.noballs;

    for (const key of Object.keys(extras)) extras[key] += ball.extras[key];
    total += ball.runs.total;
    overs.set(ball.over, (overs.get(ball.over) ?? 0) + ball.runs.total);

    for (const { playerOut, kind, fielders } of ball.wickets) {
      batter(playerOut).out = [kind, ...fielders].join(", ");
      if (!NOT_THE_BOWLERS.includes(kind)) bowler.wickets += 1;
      fallOfWickets.push({
        player: playerOut,
        teamScore: total,
        over: ball.actualDelivery,
        bowler: ball.bowler,
      });
    }
  }

  const bowling = [...bowlers.values()].map(({ legalBalls, ...rest }) => ({
    ...rest,
    overs: toOvers(legalBalls),
  }));
  const batting = [...batters.values()];

  return {
    battingTeam: score.battingTeam,
    runs: score.runs,
    wickets: score.wickets,
    overs: score.overs,
    runRate: score.runRate,
    extras,
    topScorers: leaders(batting, "runs"),
    topWicketTakers: leaders(bowling, "wickets"),
    batting,
    bowling,
    runsPerOver: [...overs].map(([over, runs]) => ({ over, runs })),
    fallOfWickets,
  };
};

const chase = (match) => {
  const { innings1, innings2 } = match.score;
  const target = innings1.runs + 1;

  if (match.status !== "completed") {
    return {
      target,
      runsNeeded: Math.max(target - innings2.runs, 0),
      ballsRemaining: 120 - innings2.legalBalls,
    };
  }
  if (innings2.runs === innings1.runs) return { target, result: "Match tied" };

  const result =
    innings2.runs > innings1.runs
      ? `${innings2.battingTeam} won by ${10 - innings2.wickets} wickets`
      : `${innings1.battingTeam} won by ${innings1.runs - innings2.runs} runs`;
  return { target, result };
};

export const buildFactSheet = (match, balls) => {
  const innings = [1, 2]
    .map((number) => ({
      number,
      balls: balls.filter((ball) => ball.innings === number),
    }))
    .filter((entry) => entry.balls.length)
    .map((entry) => ({
      innings: entry.number,
      ...summariseInnings(entry.balls, match.score[`innings${entry.number}`]),
    }));

  return {
    teams: match.teams,
    venue: match.venue,
    status: match.status,
    innings,
    ...(innings.length > 1 && { secondInnings: chase(match) }),
  };
};
