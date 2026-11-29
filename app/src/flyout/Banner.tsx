import { Button } from "../ui/Button";
import styles from "./Banner.module.css";

type BannerProps = {
  message: string;
  action: string;
  onAction: () => void;
};

/** Bandeau du flyout (Figma 22:908) : mise à jour de l'app ou du plugin. */
export function Banner({ message, action, onAction }: BannerProps) {
  return (
    <section className={styles.banner}>
      <p className={styles.message}>{message}</p>
      <Button onClick={onAction}>{action}</Button>
    </section>
  );
}
