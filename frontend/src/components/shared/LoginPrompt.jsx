function LoginPrompt({ action }) {
  return (
    <a
      href="#/login"
      className="flex min-h-12 items-center justify-center rounded-xl border border-lime px-4 text-center font-semibold text-lime"
    >
      Log in to {action}
    </a>
  );
}

export default LoginPrompt;
