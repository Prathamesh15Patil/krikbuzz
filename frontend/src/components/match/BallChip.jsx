import { ballMark } from "../../services/cricket.js";

const TONES = {
  wicket: "bg-wicket text-ink",
  boundary: "bg-run text-ink",
  extra: "border border-amber-400 text-amber-300",
  plain: "bg-raised text-white",
};

function BallChip({ ball }) {
  const mark = ballMark(ball);

  return (
    <span
      className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${TONES[mark.tone]}`}
    >
      <span aria-hidden="true">{mark.text}</span>
      <span className="sr-only">{mark.label}</span>
    </span>
  );
}

export default BallChip;
