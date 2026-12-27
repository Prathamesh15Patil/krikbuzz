import AuthForm from "../components/login/AuthForm.jsx";
import PageTitle from "../components/shared/PageTitle.jsx";

// Return to the screen the fan came from
const done = () => {
  if (window.history.length > 1) window.history.back();
  else window.location.hash = "/";
};

function Login() {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle>
        Join the <span className="text-lime">match</span>
      </PageTitle>
      <p className="text-sm text-muted">Log in to predict, chat and ask.</p>
      <AuthForm onDone={done} />
    </div>
  );
}

export default Login;
