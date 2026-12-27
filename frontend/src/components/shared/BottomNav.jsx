import Icon from "./Icon.jsx";
import { NAV } from "./nav.js";

function BottomNav({ active }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {NAV.map((item) => (
        <a
          key={item.route}
          href={`#/${item.route}`}
          aria-current={active === item.route ? "page" : undefined}
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted aria-[current]:text-lime"
        >
          <Icon name={item.icon} />
          {item.label}
        </a>
      ))}
    </nav>
  );
}

export default BottomNav;
