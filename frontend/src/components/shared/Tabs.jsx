function Tabs({ tabs, value, onChange, label }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex gap-1 rounded-full border border-line p-1"
    >
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          aria-pressed={value === tab}
          onClick={() => onChange(tab)}
          className="min-h-11 flex-1 rounded-full text-sm font-semibold text-muted aria-pressed:bg-lime aria-pressed:text-ink"
        >
          {tab}
        </button>
      ))}
    </div>
  );
}

export default Tabs;
