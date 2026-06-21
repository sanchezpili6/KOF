import { useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { Mail, Lock, User, UserPlus, LogIn } from "lucide-react";

export default function Login() {
  const navigate = useNavigate();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  useEffect(() => {
    const userType = localStorage.getItem("userType");
    if (userType) {
      navigate("/");
    }
  }, [navigate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Aquí iría la lógica de autenticación
    localStorage.setItem("userType", "registered");
    localStorage.setItem("userName", isRegister ? name : email.split("@")[0]);
    localStorage.setItem("userEmail", email);
    navigate("/");
  };

  const handleGuest = () => {
    localStorage.setItem("userType", "guest");
    navigate("/");
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-6">
      <div
        className="w-full max-w-md rounded-2xl p-10 backdrop-blur-xl shadow-2xl"
        style={{
          background: "rgba(255, 255, 255, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.5)",
        }}
      >
        {/* Logo/Title */}
        <div className="text-center mb-8">
          <h1
            className="text-6xl mb-2"
            style={{
              color: "var(--evergreen)",
              textShadow: "3px 3px 6px rgba(79, 119, 45, 0.2)",
              fontWeight: "700",
              letterSpacing: "0.05em"
            }}
          >
            KOF
          </h1>
          <p
            className="text-lg mb-3"
            style={{
              color: "var(--hunter-green)",
              fontWeight: "500"
            }}
          >
            Kobo Oficial de la Federación
          </p>
          <div
            className="h-1.5 w-32 mx-auto rounded-full shadow-lg mb-6"
            style={{
              background:
                "linear-gradient(90deg, var(--hunter-green), var(--fern), var(--palm-leaf))",
            }}
          />
          <p style={{ color: "var(--hunter-green)" }}>
            {isRegister ? "Crea tu cuenta" : "Inicia sesión"}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {isRegister && (
            <div>
              <label
                htmlFor="name"
                className="block mb-2 flex items-center gap-2"
                style={{ color: "var(--evergreen)", fontWeight: "500" }}
              >
                <User size={18} />
                Nombre
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required={isRegister}
                className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
                style={{
                  background: "rgba(255, 255, 255, 0.7)",
                  border: "2px solid rgba(144, 169, 85, 0.3)",
                  color: "var(--evergreen)",
                }}
                onFocus={(e) => (e.target.style.borderColor = "var(--fern)")}
                onBlur={(e) =>
                  (e.target.style.borderColor = "rgba(144, 169, 85, 0.3)")
                }
              />
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="block mb-2 flex items-center gap-2"
              style={{ color: "var(--evergreen)", fontWeight: "500" }}
            >
              <Mail size={18} />
              Correo electrónico
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
              style={{
                background: "rgba(255, 255, 255, 0.7)",
                border: "2px solid rgba(144, 169, 85, 0.3)",
                color: "var(--evergreen)",
              }}
              onFocus={(e) => (e.target.style.borderColor = "var(--fern)")}
              onBlur={(e) =>
                (e.target.style.borderColor = "rgba(144, 169, 85, 0.3)")
              }
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block mb-2 flex items-center gap-2"
              style={{ color: "var(--evergreen)", fontWeight: "500" }}
            >
              <Lock size={18} />
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-5 py-3 rounded-xl transition-all focus:outline-none backdrop-blur-sm shadow-lg"
              style={{
                background: "rgba(255, 255, 255, 0.7)",
                border: "2px solid rgba(144, 169, 85, 0.3)",
                color: "var(--evergreen)",
              }}
              onFocus={(e) => (e.target.style.borderColor = "var(--fern)")}
              onBlur={(e) =>
                (e.target.style.borderColor = "rgba(144, 169, 85, 0.3)")
              }
            />
          </div>

          <button
            type="submit"
            className="w-full py-4 rounded-xl transition-all hover:scale-105 hover:shadow-2xl backdrop-blur-lg shadow-xl flex items-center justify-center gap-3"
            style={{
              background: "rgba(79, 119, 45, 0.85)",
              border: "1px solid rgba(255, 255, 255, 0.3)",
              color: "white",
              fontSize: "1.125rem",
            }}
          >
            {isRegister ? (
              <>
                <UserPlus size={22} />
                Registrarse
              </>
            ) : (
              <>
                <LogIn size={22} />
                Iniciar sesión
              </>
            )}
          </button>
        </form>

        {/* Toggle Login/Register */}
        <div className="text-center mt-6">
          <button
            onClick={() => setIsRegister(!isRegister)}
            className="transition-colors"
            style={{ color: "var(--hunter-green)" }}
          >
            {isRegister ? (
              <>
                ¿Ya tienes cuenta?{" "}
                <span style={{ color: "var(--fern)", fontWeight: "500" }}>
                  Inicia sesión
                </span>
              </>
            ) : (
              <>
                ¿No tienes cuenta?{" "}
                <span style={{ color: "var(--fern)", fontWeight: "500" }}>
                  Regístrate
                </span>
              </>
            )}
          </button>
        </div>

        {/* Divider */}
        <div className="flex items-center gap-4 my-6">
          <div
            className="flex-1 h-px"
            style={{ backgroundColor: "rgba(144, 169, 85, 0.3)" }}
          />
          <span style={{ color: "var(--hunter-green)" }}>o</span>
          <div
            className="flex-1 h-px"
            style={{ backgroundColor: "rgba(144, 169, 85, 0.3)" }}
          />
        </div>

        {/* Guest Button */}
        <button
          onClick={handleGuest}
          className="w-full py-4 rounded-xl transition-all hover:scale-105 hover:shadow-xl backdrop-blur-lg shadow-lg flex items-center justify-center gap-3"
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
      </div>
    </div>
  );
}
