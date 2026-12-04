import { useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { Mail, Lock, User, UserPlus, LogIn, Shield } from "lucide-react";
import GoogleButton from "./auth/GoogleButton";
import { SECURITY_QUESTIONS } from "../lib/securityQuestions";
import * as authApi from "../lib/authApi";
import type { AuthUser } from "../lib/authApi";

type Mode =
  | "login"
  | "register-step1"
  | "register-step2"
  | "forgot-step1"
  | "forgot-step2"
  | "forgot-step3";

export default function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [securityQuestion, setSecurityQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [forgotSecurityQuestion, setForgotSecurityQuestion] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  useEffect(() => {
    const userType = localStorage.getItem("userType");
    if (userType) {
      navigate("/");
    }
  }, [navigate]);

  const completeAuth = (user: AuthUser) => {
    localStorage.setItem("userType", "registered");
    localStorage.setItem("userName", user.name);
    localStorage.setItem("userEmail", user.email);
    navigate("/");
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await authApi.login({ email, password });
      completeAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setMode("register-step2");
  };

  const handleRegisterStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await authApi.register({
        name,
        email,
        password,
        security_question: securityQuestion,
        security_answer: securityAnswer,
      });
      completeAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar el registro.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { security_question } = await authApi.forgotPasswordLookup({ email });
      setForgotSecurityQuestion(security_question);
      setMode("forgot-step2");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar la recuperación.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { reset_token } = await authApi.forgotPasswordVerify({
        email,
        security_answer: securityAnswer,
      });
      setResetToken(reset_token);
      setMode("forgot-step3");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Respuesta incorrecta.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotStep3Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setLoading(true);
    try {
      await authApi.forgotPasswordReset({ reset_token: resetToken, new_password: newPassword });
      setPassword("");
      setSecurityAnswer("");
      setNewPassword("");
      setConfirmNewPassword("");
      setMode("login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo restablecer la contraseña.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (idToken: string) => {
    setError(null);
    setLoading(true);
    try {
      const user = await authApi.googleAuth({ id_token: idToken });
      completeAuth(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo continuar con Google.");
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = () => {
    localStorage.setItem("userType", "guest");
    navigate("/");
  };

  const isRegisterFlow = mode === "register-step1" || mode === "register-step2";
  const isForgotFlow = mode === "forgot-step1" || mode === "forgot-step2" || mode === "forgot-step3";

  return (
    <div className="min-h-screen relative flex items-center justify-center p-6">
      <div
        className="w-full max-w-md rounded-2xl p-10 backdrop-blur-xl shadow-2xl"
        style={{
          background: "rgba(255, 255, 255, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.5)",
        }}
      >
        <div className="text-center mb-8">
          <h1
            className="text-6xl mb-2"
            style={{
              color: "var(--evergreen)",
              textShadow: "3px 3px 6px rgba(79, 119, 45, 0.2)",
              fontWeight: "700",
              letterSpacing: "0.05em",
            }}
          >
            KOF
          </h1>
          <p className="text-lg mb-3" style={{ color: "var(--hunter-green)", fontWeight: "500" }}>
            Kobo Oficial de la Federación
          </p>
          <div
            className="h-1.5 w-32 mx-auto rounded-full shadow-lg mb-6"
            style={{
              background: "linear-gradient(90deg, var(--hunter-green), var(--fern), var(--palm-leaf))",
            }}
          />
          {isRegisterFlow && (
            <div className="flex justify-center gap-1.5 mb-3">
              <span className="h-1.5 w-8 rounded-full" style={{ background: "var(--fern)" }} />
              <span
                className="h-1.5 w-8 rounded-full"
                style={{
                  background: mode === "register-step2" ? "var(--fern)" : "rgba(144, 169, 85, 0.3)",
                }}
              />
            </div>
          )}
          <p style={{ color: "var(--hunter-green)" }}>
            {mode === "login" && "Inicia sesión"}
            {mode === "register-step1" && "Crea tu cuenta · Paso 1 de 2"}
            {mode === "register-step2" && "Crea tu cuenta · Paso 2 de 2"}
            {mode === "forgot-step1" && "Recuperar contraseña"}
            {mode === "forgot-step2" && "Recuperar contraseña"}
            {mode === "forgot-step3" && "Recuperar contraseña"}
          </p>
        </div>

        {error && (
          <div
            className="mb-4 px-4 py-2 rounded-xl text-sm"
            style={{ background: "rgba(212, 24, 61, 0.1)", color: "#d4183d" }}
          >
            {error}
          </div>
        )}

        {mode === "login" && (
          <form onSubmit={handleLoginSubmit} className="space-y-5">
            <TextField
              id="email"
              label="Correo electrónico"
              icon={<Mail size={18} />}
              type="email"
              value={email}
              onChange={setEmail}
            />
            <TextField
              id="password"
              label="Contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={password}
              onChange={setPassword}
            />
            <SubmitButton loading={loading} icon={<LogIn size={22} />} label="Iniciar sesión" />
            <button
              type="button"
              onClick={() => setMode("forgot-step1")}
              className="w-full text-center transition-colors"
              style={{ color: "var(--hunter-green)" }}
            >
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        )}

        {mode === "register-step1" && (
          <form onSubmit={handleRegisterStep1Next} className="space-y-5">
            <TextField id="name" label="Nombre" icon={<User size={18} />} type="text" value={name} onChange={setName} />
            <TextField
              id="email"
              label="Correo electrónico"
              icon={<Mail size={18} />}
              type="email"
              value={email}
              onChange={setEmail}
            />
            <TextField
              id="password"
              label="Contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={password}
              onChange={setPassword}
            />
            <TextField
              id="confirmPassword"
              label="Confirmar contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={confirmPassword}
              onChange={setConfirmPassword}
            />
            <SubmitButton loading={false} icon={<UserPlus size={22} />} label="Siguiente" />
          </form>
        )}

        {mode === "register-step2" && (
          <form onSubmit={handleRegisterStep2Submit} className="space-y-5">
            <div>
              <label
                htmlFor="securityQuestion"
                className="block mb-2 flex items-center gap-2"
                style={{ color: "var(--evergreen)", fontWeight: "500" }}
              >
                <Shield size={18} />
                Pregunta de seguridad
              </label>
              <select
                id="securityQuestion"
                value={securityQuestion}
                onChange={(e) => setSecurityQuestion(e.target.value)}
                className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
                style={{
                  background: "rgba(255, 255, 255, 0.7)",
                  border: "2px solid rgba(144, 169, 85, 0.3)",
                  color: "var(--evergreen)",
                }}
              >
                {SECURITY_QUESTIONS.map((question) => (
                  <option key={question} value={question}>
                    {question}
                  </option>
                ))}
              </select>
            </div>
            <TextField
              id="securityAnswer"
              label="Respuesta"
              icon={<Shield size={18} />}
              type="text"
              value={securityAnswer}
              onChange={setSecurityAnswer}
            />
            <SubmitButton loading={loading} icon={<UserPlus size={22} />} label="Registrarse" />
            <button
              type="button"
              onClick={() => setMode("register-step1")}
              className="w-full text-center transition-colors"
              style={{ color: "var(--hunter-green)" }}
            >
              ← Atrás
            </button>
          </form>
        )}

        {mode === "forgot-step1" && (
          <form onSubmit={handleForgotStep1Submit} className="space-y-5">
            <TextField
              id="email"
              label="Correo electrónico"
              icon={<Mail size={18} />}
              type="email"
              value={email}
              onChange={setEmail}
            />
            <SubmitButton loading={loading} icon={<LogIn size={22} />} label="Continuar" />
            <button
              type="button"
              onClick={() => setMode("login")}
              className="w-full text-center transition-colors"
              style={{ color: "var(--hunter-green)" }}
            >
              ← Volver a inicio de sesión
            </button>
          </form>
        )}

        {mode === "forgot-step2" && (
          <form onSubmit={handleForgotStep2Submit} className="space-y-5">
            <div
              className="px-4 py-3 rounded-xl text-center"
              style={{ background: "rgba(144, 169, 85, 0.15)", color: "var(--evergreen)", fontWeight: "500" }}
            >
              {forgotSecurityQuestion}
            </div>
            <TextField
              id="securityAnswer"
              label="Respuesta"
              icon={<Shield size={18} />}
              type="text"
              value={securityAnswer}
              onChange={setSecurityAnswer}
            />
            <SubmitButton loading={loading} icon={<Shield size={22} />} label="Verificar" />
            <button
              type="button"
              onClick={() => setMode("login")}
              className="w-full text-center transition-colors"
              style={{ color: "var(--hunter-green)" }}
            >
              ← Volver a inicio de sesión
            </button>
          </form>
        )}

        {mode === "forgot-step3" && (
          <form onSubmit={handleForgotStep3Submit} className="space-y-5">
            <TextField
              id="newPassword"
              label="Nueva contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={newPassword}
              onChange={setNewPassword}
            />
            <TextField
              id="confirmNewPassword"
              label="Confirmar contraseña"
              icon={<Lock size={18} />}
              type="password"
              value={confirmNewPassword}
              onChange={setConfirmNewPassword}
            />
            <SubmitButton loading={loading} icon={<UserPlus size={22} />} label="Guardar y continuar" />
          </form>
        )}

        {!isForgotFlow && (
        <div className="text-center mt-6">
          <button
            onClick={() => setMode(mode === "login" ? "register-step1" : "login")}
            className="transition-colors"
            style={{ color: "var(--hunter-green)" }}
          >
            {isRegisterFlow ? (
              <>
                ¿Ya tienes cuenta?{" "}
                <span style={{ color: "var(--fern)", fontWeight: "500" }}>Inicia sesión</span>
              </>
            ) : (
              <>
                ¿No tienes cuenta?{" "}
                <span style={{ color: "var(--fern)", fontWeight: "500" }}>Regístrate</span>
              </>
            )}
          </button>
        </div>
        )}

        {mode !== "register-step2" && !isForgotFlow && (
          <>
            <div className="flex items-center gap-4 my-6">
              <div className="flex-1 h-px" style={{ backgroundColor: "rgba(144, 169, 85, 0.3)" }} />
              <span style={{ color: "var(--hunter-green)" }}>o</span>
              <div className="flex-1 h-px" style={{ backgroundColor: "rgba(144, 169, 85, 0.3)" }} />
            </div>

            <GoogleButton onCredential={handleGoogleCredential} />

            <button
              onClick={handleGuest}
              className="w-full py-4 mt-3 rounded-xl transition-all hover:scale-105 hover:shadow-xl backdrop-blur-lg shadow-lg flex items-center justify-center gap-3"
              style={{
                background: "rgba(144, 169, 85, 0.6)",
                border: "1px solid rgba(255, 255, 255, 0.3)",
                color: "white",
                fontSize: "1.125rem",
              }}
            >
              <User size={22} />
              Continuar como invitado
            </button>
          </>
        )}
      </div>
    </div>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  type: string;
  value: string;
  onChange: (value: string) => void;
}

function TextField({ id, label, icon, type, value, onChange }: TextFieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block mb-2 flex items-center gap-2"
        style={{ color: "var(--evergreen)", fontWeight: "500" }}
      >
        {icon}
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
        style={{
          background: "rgba(255, 255, 255, 0.7)",
          border: "2px solid rgba(144, 169, 85, 0.3)",
          color: "var(--evergreen)",
        }}
        onFocus={(e) => (e.target.style.borderColor = "var(--fern)")}
        onBlur={(e) => (e.target.style.borderColor = "rgba(144, 169, 85, 0.3)")}
      />
    </div>
  );
}

interface SubmitButtonProps {
  loading: boolean;
  icon: React.ReactNode;
  label: string;
}

function SubmitButton({ loading, icon, label }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full py-4 rounded-xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl flex items-center justify-center gap-3 disabled:opacity-60 disabled:hover:scale-100"
      style={{
        background: "rgba(79, 119, 45, 0.85)",
        border: "1px solid rgba(255, 255, 255, 0.3)",
        color: "white",
        fontSize: "1.125rem",
      }}
    >
      {icon}
      {loading ? "Un momento…" : label}
    </button>
  );
}
