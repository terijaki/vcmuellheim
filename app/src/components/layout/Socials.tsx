import {
  FaFacebook as IconFacebook,
  FaInstagram as IconInstagram,
} from "@webapp/components/icons";
import { Instagram } from "@project.config";

export default function socialList() {
  const socials = [
    {
      name: "Instagram",
      href: `https://www.instagram.com/${Instagram.mainAccount}`,
      icon: <IconInstagram />,
      target: "_blank",
      rel: "noreferrer",
    },
    {
      name: "Facebook",
      href: "https://www.facebook.com/VCMuellheim/",
      icon: <IconFacebook />,
      target: "_blank",
      rel: "noreferrer",
    },
  ];
  return socials;
}
