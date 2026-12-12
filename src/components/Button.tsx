import { scrollToY } from "../lib/smoothScroll";

interface Props {
  text: string;
  className?: string;
  id?: string; // scroll to key
  href?: string;
  target?: string;
  rel?: string;
  arrowImg?: string;
  arrowAlt?: string;
  /** solid (default) = filled accent; ghost = hairline outline, fills on hover */
  variant?: "solid" | "ghost";
}

const Button = ({
  text,
  className = "",
  id = "",
  href,
  target,
  rel,
  arrowImg = "/images/arrow-down.svg",
  arrowAlt = "arrow",
  variant = "solid",
}: Props) => {
  const ghost = variant === "ghost" ? " cta-button--ghost" : "";

  const content = (
    <div className={`cta-button group size-full${ghost}`}>
      <div className="bg-circle" />
      <p className="text">{text}</p>
      <div className="arrow-wrapper">
        <img src={arrowImg} alt={arrowAlt} />
      </div>
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target={target ?? "_blank"}
        rel={rel ?? "noreferrer"}
        className={`cta-wrapper select-none ${className}`}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={`cta-wrapper appearance-none select-none ${className}`}
      onClick={() => {
        const targetEl = document.getElementById(id);
        if (targetEl && id) {
          const offset = 84;
          const top =
            targetEl.getBoundingClientRect().top + window.scrollY - offset;
          scrollToY(top);
        }
      }}
    >
      {content}
    </button>
  );
};

export default Button;