function PageTitle({ children }) {
  return (
    <h1 className="font-display text-4xl leading-none font-extrabold italic uppercase">
      {children}
    </h1>
  );
}

export default PageTitle;
