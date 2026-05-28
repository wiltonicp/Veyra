import { createBrowserRouter, Navigate } from "react-router-dom";
import { AuthGate } from "@/components/AuthGate";
import { ShellFrame } from "@/components/ShellFrame";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { MediaDetailScreen } from "@/features/details/MediaDetailScreen";
import { CategoryDetailScreen } from "@/features/library/CategoryDetailScreen";
import { LibraryScreen } from "@/features/library/LibraryScreen";
import { PlaybackScreen } from "@/features/playback/PlaybackScreen";

export const router = createBrowserRouter([
  {
    path: "/play/:itemId",
    element: <PlaybackScreen />,
  },
  {
    path: "/",
    element: <ShellFrame />,
    children: [
      {
        path: "login",
        element: <LoginScreen />,
      },
      {
        element: <AuthGate />,
        children: [
          {
            index: true,
            element: <Navigate to="/library" replace />,
          },
          {
            path: "library",
            element: <LibraryScreen />,
          },
          {
            path: "library/:categoryId",
            element: <CategoryDetailScreen />,
          },
          {
            path: "media/:itemId",
            element: <MediaDetailScreen />,
          },
        ],
      },
    ],
  },
]);
