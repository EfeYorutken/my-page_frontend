import summary from "../../data/summary.json";
import socials from "../../data/socials.json";
import type { LanguageOptions } from "../../types";
import SectionHeader from "./section_heading";
import HighlightComponent from "./highlihgting_component";

type SocialEntry = {
  url: string;
  icon: { dark: string; light: string };
};

const href_for = (name: string, value: string) => {
  if (name.toLowerCase() === "gmail") {
    return `mailto:${value}`;
  }
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }
  return `https://${value}`;
};

const AboutMe = (param: { lang: LanguageOptions, importants: string[], isLight: boolean }) => {

  const title = param.lang === "tr" ? "Hakkımda" : "About Me";
  const intro = param.lang === "tr" ? summary.tr : summary.en;
  const social_entries = Object.entries(socials as Record<string, SocialEntry>);

  return (
    <div className="about-section">
      <SectionHeader title={title} />

      <div className="about-body">
        <div className="about-text">
          <p>
            <HighlightComponent content={intro} important_parts={param.importants} />
          </p>
        </div>

        <div className="about-socials">
          {social_entries.map(([name, value]) => {
            const href = href_for(name, value.url);
            const is_mail = href.startsWith("mailto:");
            return (
              <a
                key={name}
                className="about-social-link"
                href={href}
                aria-label={name}
                title={name}
                target={is_mail ? undefined : "_blank"}
                rel={is_mail ? undefined : "noreferrer"}
                dangerouslySetInnerHTML={{ __html: value.icon[param.isLight ? "light" : "dark"] }}
              />
            );
          })}
        </div>

        <div className="about-photo">
          <div className="photo-flip">
            <div className="photo-inner">
              <img className="photo-face photo-front" src="/comics/comic_version_smile.jpeg" alt="Efe comic portrait" />
              <img className="photo-face photo-back" src="/foto.jpeg" alt="Efe portrait" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutMe;
