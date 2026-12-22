export type InteractiveCourse = {
  id: string;
  title: string;
  category: string;
  description: string;
  duration: string;
  formUrl: string | null;
};

export type OnlineCourse = {
  id: string;
  title: string;
  category: string;
  description: string;
  duration: string;
  lessons: number;
  art: string;
  symbol: string;
  phone: string | null;
};

export const interactiveCourses: InteractiveCourse[] = [
  {
    id: "design-thinking-workshop",
    title: "Design Thinking Workshop",
    category: "Creative practice",
    description: "Explore a human-centred approach to problem solving through a collaborative, hands-on workshop.",
    duration: "3 hours",
    formUrl: null,
  },
  {
    id: "career-ready-communication",
    title: "Career-ready Communication",
    category: "Career skills",
    description: "Practice the conversations, listening, and presentation skills that help ideas land with confidence.",
    duration: "2.5 hours",
    formUrl: null,
  },
  {
    id: "project-planning-lab",
    title: "Project Planning Lab",
    category: "Professional skills",
    description: "Turn a broad idea into a practical plan with clear milestones, roles, and next steps.",
    duration: "Half day",
    formUrl: null,
  },
];

export const onlineCourses: OnlineCourse[] = [
  {
    id: "digital-confidence",
    title: "Digital Confidence",
    category: "Digital foundations",
    description: "Build a confident foundation in everyday digital tools, collaboration, and online work.",
    duration: "2h 40m",
    lessons: 8,
    art: "blue",
    symbol: "01",
    phone: null,
  },
  {
    id: "project-management",
    title: "Project Management Essentials",
    category: "Professional skills",
    description: "Learn to shape a project, set priorities, and keep a team moving in the same direction.",
    duration: "3h 15m",
    lessons: 10,
    art: "cream",
    symbol: "02",
    phone: null,
  },
  {
    id: "career-communication",
    title: "Communication for the Workplace",
    category: "Career skills",
    description: "Share ideas clearly, collaborate thoughtfully, and make your work easier to understand.",
    duration: "1h 55m",
    lessons: 6,
    art: "lilac",
    symbol: "03",
    phone: null,
  },
  {
    id: "creative-problem-solving",
    title: "Creative Problem Solving",
    category: "Creative practice",
    description: "Break down complex challenges and explore practical routes from question to solution.",
    duration: "2h 20m",
    lessons: 7,
    art: "teal",
    symbol: "04",
    phone: null,
  },
  {
    id: "personal-brand",
    title: "Your Professional Story",
    category: "Career skills",
    description: "Recognize your strengths and explain what you bring to a team, role, or opportunity.",
    duration: "1h 35m",
    lessons: 5,
    art: "peach",
    symbol: "05",
    phone: null,
  },
  {
    id: "data-literacy",
    title: "Data Literacy: A First Look",
    category: "Digital foundations",
    description: "Read everyday data with curiosity and turn simple observations into better questions.",
    duration: "2h 05m",
    lessons: 7,
    art: "ink",
    symbol: "06",
    phone: null,
  },
];
