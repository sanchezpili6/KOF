import { RouterProvider } from "react-router";
import { router } from "./routes";
import SourceLink from "./components/SourceLink";

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      <SourceLink />
    </>
  );
}
