function BrandMark() {
  return (
    <a
      href="#/"
      className="flex min-h-11 items-center gap-2"
      aria-label="Krikbuzz Live home"
    >
      <img src="/favicon.svg" alt="" width="28" height="28" />
      <span className="font-display text-2xl font-extrabold italic">
        Krikbuzz
      </span>
      <span className="rounded-md bg-lime px-1.5 text-xs font-bold text-ink">
        Live
      </span>
    </a>
  );
}

export default BrandMark;
