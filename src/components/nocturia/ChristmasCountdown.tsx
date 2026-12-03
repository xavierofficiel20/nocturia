import { useEffect, useState } from "react";
import { TreePine } from "lucide-react";

export function ChristmasCountdown() {
  const [message, setMessage] = useState("");
  const [days, setDays] = useState(0);

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const currentYear = now.getFullYear();
      const christmas = new Date(currentYear, 11, 25, 0, 0, 0, 0); // 25 décembre
      const newYear = new Date(currentYear + 1, 0, 1, 0, 0, 0, 0); // 1 janvier

      const diffMs = christmas.getTime() - now.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (now.getMonth() === 11 && now.getDate() === 25) {
        setMessage("🎄 Joyeux Noël à toute la communauté !");
        setDays(0);
      } else if (now.getMonth() === 11 && now.getDate() > 25) {
        setMessage("✨ Bonnes fêtes de fin d'année !");
        setDays(0);
      } else if (diffDays > 0) {
        setMessage(`🎄 Noël dans ${diffDays} jour${diffDays > 1 ? "s" : ""}`);
        setDays(diffDays);
      } else {
        setMessage("✨ Bonnes fêtes de fin d'année !");
        setDays(0);
      }
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 60 * 60 * 1000); // Mise à jour toutes les heures
    return () => clearInterval(timer);
  }, []);

  if (!message) return null;

  return (
    <span className="christmas-countdown">
      <TreePine className="h-3.5 w-3.5" />
      {message}
    </span>
  );
}
