import { createBrowserRouter, Navigate } from "react-router";
import Home from "./components/Home";
import DOF from "./components/DOF";
import Profile from "./components/Profile";
import Login from "./components/Login";

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const userType = localStorage.getItem("userType");
  return userType ? <>{children}</> : <Navigate to="/login" replace />;
};

export const router = createBrowserRouter([
  {
    path: "/login",
    Component: Login,
  },
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <Home />
      </ProtectedRoute>
    ),
  },
  {
    path: "/dof",
    element: (
      <ProtectedRoute>
        <DOF />
      </ProtectedRoute>
    ),
  },
  {
    path: "/profile",
    element: (
      <ProtectedRoute>
        <Profile />
      </ProtectedRoute>
    ),
  },
]);
