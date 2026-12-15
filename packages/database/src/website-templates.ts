import type { ContentBlock } from "./website-blocks.js";

interface TemplatePage {
  title: string;
  slug: string;
  blocks: ContentBlock[];
}

interface WebsiteTemplate {
  key: string;
  name: string;
  description: string;
  pages: TemplatePage[];
}

const contact: TemplatePage = {
  title: "Contact",
  slug: "contact",
  blocks: [{ kind: "contact" }, { kind: "enquiry", text: "Send the club a message" }],
};

const teams: TemplatePage = {
  title: "Teams",
  slug: "teams",
  blocks: [{ kind: "teams" }],
};

const news: TemplatePage = { title: "News", slug: "news", blocks: [{ kind: "news" }] };

const matches: TemplatePage = {
  title: "Matches",
  slug: "matches",
  blocks: [
    { kind: "heading", text: "Upcoming fixtures" },
    { kind: "fixtures" },
    { kind: "heading", text: "Recent results" },
    { kind: "results" },
  ],
};

export const WEBSITE_TEMPLATES: WebsiteTemplate[] = [
  {
    key: "matchday",
    name: "Matchday club",
    description: "Lead with fixtures and results for players and supporters.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { kind: "hero", text: "Your club. Your cricket.", caption: "Follow the action, meet the team and find your place in the game.", ctaLabel: "Meet the teams", ctaUrl: "#teams" },
          { kind: "heading", text: "Next fixtures" },
          { kind: "fixtures" },
          { kind: "heading", text: "Latest results" },
          { kind: "results" },
          { kind: "heading", text: "Club news" },
          { kind: "news" },
        ],
      },
      matches,
      teams,
      news,
      contact,
    ],
  },
  {
    key: "community",
    name: "Community club",
    description: "Introduce the club and make it easy for new members and volunteers to get in touch.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { kind: "hero", text: "Your club. Your cricket.", caption: "Follow the action, meet the team and find your place in the game.", ctaLabel: "Meet the teams", ctaUrl: "#teams" },
          { kind: "feature", caption: "Our community", text: "More than matchday", items: [{ value: "Introduce your club and tell visitors how they can play, volunteer or support the team." }], ctaLabel: "Get involved", ctaUrl: "#get-involved" },
          { kind: "heading", text: "Our teams" },
          { kind: "teams" },
        ],
      },
      {
        slug: "get-involved",
        title: "Get involved",
        blocks: [
          { kind: "paragraph", text: "Tell us how you’d like to get involved and we’ll help you find the right team or opportunity." },
          { kind: "enquiry", text: "Ask about joining or volunteering" },
        ],
      },
      teams,
      news,
      contact,
    ],
  },
  {
    key: "academy",
    name: "Cricket academy",
    description: "Showcase your squads and give families a clear place to ask about the programme.",
    pages: [
      {
        slug: "home",
        title: "Home",
        blocks: [
          { kind: "hero", text: "Welcome to our cricket academy" },
          { kind: "heading", text: "Academy squads" },
          { kind: "teams" },
          { kind: "heading", text: "Upcoming fixtures" },
          { kind: "fixtures" },
        ],
      },
      {
        slug: "programme",
        title: "Programme",
        blocks: [
          { kind: "paragraph", text: "Contact the academy to learn about training, age groups and how to get started." },
          { kind: "enquiry", text: "Ask about the programme" },
        ],
      },
      teams,
      matches,
      news,
      contact,
    ],
  },
];
