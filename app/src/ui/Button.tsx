import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** `primary` : Figma 15:768 (orange) ; `secondary` : Figma 22:878 (contour). */
  variant?: "primary" | "secondary";
};

/** Bouton pleine largeur de 32 px des panneaux (premier lancement, mise à jour, bandeaux). */
export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[styles.button, className].filter(Boolean).join(" ")}
      data-variant={variant}
      {...props}
    />
  );
}
