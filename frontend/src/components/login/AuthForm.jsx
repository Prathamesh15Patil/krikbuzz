import { useState } from "react";

import { api } from "../../services/api.js";
import { useApp } from "../../services/appContext.js";
import PrimaryButton from "../PrimaryButton.jsx";
import Tabs from "../shared/Tabs.jsx";

const validate = ({ name, email, password }, signup) => {
  if (signup && !name.trim()) return ["name", "Enter your name."];
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return ["email", "Enter a valid email address."];
  }
  if (signup && password.length < 8) {
    return ["password", "Password needs at least 8 characters."];
  }
  return password ? null : ["password", "Enter your password."];
};

function AuthForm({ onDone }) {
  const { auth } = useApp();
  const [mode, setMode] = useState("Log in");
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [problem, setProblem] = useState(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const signup = mode === "Sign up";

  const submit = async (event) => {
    event.preventDefault();
    const invalid = validate(values, signup);
    if (invalid) {
      setProblem(invalid);
      event.target.elements[invalid[0]].focus();
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      const { name, email, password } = values;
      auth.signIn(
        await (signup
          ? api.signup({ name, email, password })
          : api.login({ email, password })),
      );
      onDone();
    } catch (failure) {
      setProblem([null, failure.message]);
      setBusy(false);
    }
  };

  const input = (name, label, props) => (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={name}
        name={name}
        className="field"
        value={values[name]}
        onChange={(event) =>
          setValues({ ...values, [name]: event.target.value })
        }
        aria-invalid={problem?.[0] === name}
        aria-describedby={problem?.[0] === name ? "auth-error" : undefined}
        {...props}
      />
    </div>
  );

  return (
    <form noValidate onSubmit={submit} className="card space-y-4">
      <Tabs
        label="Account"
        tabs={["Log in", "Sign up"]}
        value={mode}
        onChange={(next) => {
          setMode(next);
          setProblem(null);
        }}
      />
      {signup && input("name", "Name", { autoComplete: "name", maxLength: 50 })}
      {input("email", "Email", { type: "email", autoComplete: "email" })}
      {input("password", "Password", {
        type: show ? "text" : "password",
        autoComplete: signup ? "new-password" : "current-password",
        maxLength: 72,
      })}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={show}
          onChange={() => setShow(!show)}
          className="size-5 accent-lime"
        />
        Show password
      </label>
      <p id="auth-error" role="alert" className="text-sm text-wicket empty:hidden">
        {problem?.[1]}
      </p>
      <PrimaryButton type="submit" className="w-full" disabled={busy}>
        {busy ? "Please wait" : mode}
      </PrimaryButton>
    </form>
  );
}

export default AuthForm;
