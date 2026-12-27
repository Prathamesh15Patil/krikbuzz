import { useApp } from "../../services/appContext.js";
import BrandMark from "../BrandMark.jsx";
import Icon from "./Icon.jsx";
import { NAV } from "./nav.js";

const STATUS = {
  live: { text: "Live", dot: "bg-run" },
  connecting: { text: "Connecting", dot: "bg-muted" },
  reconnecting: { text: "Reconnecting", dot: "bg-amber-400" },
};

function Header({ active }) {
  const { auth, live } = useApp();
  const status = STATUS[live.status];

  return (
    <header className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2">
      <BrandMark />
      <nav className="mx-auto hidden gap-2 lg:flex" aria-label="Main">
        {NAV.map((item) => (
          <a
            key={item.route}
            href={`#/${item.route}`}
            aria-current={active === item.route ? "page" : undefined}
            className="border-b-2 border-transparent px-4 py-2 font-semibold text-muted aria-[current]:border-lime aria-[current]:text-white"
          >
            {item.label}
          </a>
        ))}
      </nav>
      <p
        className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-muted lg:ml-0"
        role="status"
      >
        <span className={`size-2 rounded-full ${status.dot}`} />
        {status.text}
      </p>
      {auth.user ? (
        <button
          type="button"
          onClick={auth.signOut}
          className="min-h-11 rounded-xl border border-line px-3 text-sm font-semibold"
          aria-label={`Log out ${auth.user.name}`}
        >
          Log out
        </button>
      ) : (
        <a
          href="#/login"
          className="flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold"
        >
          <Icon name="user" className="size-4" />
          Log in
        </a>
      )}
    </header>
  );
}

export default Header;
