import { shortName } from "../../services/cricket.js";

const LOGOS = {
  MI: "/mi.svg",
  RCB: "/rcb.svg",
  GT: "/gt.svg",
  PBKS: "/punjab.svg",
};

function TeamBadge({ team }) {
  const short = shortName(team);
  const logo = LOGOS[short];

  return (
    <div className="flex flex-col items-center gap-1" title={team}>
      {logo ? (
        <img
          src={logo}
          alt=""
          width="64"
          height="64"
          className="size-16 object-contain"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-16 items-center justify-center rounded-full bg-raised font-display text-lg font-extrabold"
        >
          {short}
        </span>
      )}
      <span className="text-sm font-bold">{short}</span>
    </div>
  );
}

export default TeamBadge;
