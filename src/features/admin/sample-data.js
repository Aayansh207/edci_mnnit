import { localDate } from "./dates.js";
import { sampleBranches, sampleStudents } from "./sample-students.js";
import { sampleAuditLogs } from "./sample-audit.js";

const candidates = [
  "Aarav Mehta",
  "Diya Kapoor",
  "Rohan Shah",
  "Ananya Rao",
  "Kabir Sharma",
  "Sara Khan",
  "Arjun Das",
  "Isha Patel",
  "Neil Jain",
  "Mira Sen",
  "Dev Roy",
  "Riya Singh",
];
const employers = [
  ["Orbit Labs", "Software", "Bengaluru"],
  ["Northstar", "Fintech", "Mumbai"],
  ["Pixelcraft", "Design", "Pune"],
  ["Terra Grid", "Energy", "Delhi"],
  ["Cobalt AI", "AI", "Hyderabad"],
  ["Meridian", "Education", "Chennai"],
];

const resumeExamples = [
  {
    skills: ["React", "TypeScript", "CSS"],
    project: "Campus timetable",
    summary: "Built a mobile schedule with keyboard navigation and saved filters for six departments.",
  },
  {
    skills: ["SQL", "Python", "Excel"],
    project: "Canteen demand study",
    summary: "Compared daily orders across three outlets and charted peak demand by meal period.",
  },
  {
    skills: ["Figma", "Prototyping", "User research"],
    project: "Library search",
    summary: "Interviewed students and tested a redesigned book reservation flow.",
  },
  {
    skills: ["Scheduling", "Excel", "Logistics"],
    project: "Student innovation fair",
    summary: "Coordinated room assignments and volunteer shifts for 24 project teams.",
  },
];

// Enrich records saved by earlier previews without resetting their status history.
export function withSampleProfiles(records) {
  const applications = records.applications.map((app, index) => {
    const graduation = Number(app.batch);
    return {
      enrollment: graduation - 4 + "DEMO" + String(index + 1).padStart(3, "0"),
      degree: "B.Tech",
      semester: app.batch === "2027" ? 7 : 5,
      backlogs: 0,
      transcript: app.eligibility === "Pending" ? "Pending verification" : "Verified",
      resume: index === 5 ? null : resumeExamples[index % resumeExamples.length],
      ...app,
    };
  });
  return {
    ...records,
    applications,
    branches: sampleBranches,
    students: records.students ?? sampleStudents(applications),
    auditLogs: records.auditLogs ?? sampleAuditLogs(),
  };
}

export function sampleData() {
  const now = new Date();
  function day(offset) {
    const date = new Date(now);
    date.setDate(date.getDate() + offset);
    return localDate(date);
  }
  const companies = employers.map(([name, sector, city], index) => ({
    id: "company-" + index,
    name,
    sector,
    city,
    email: "careers" + index + "@example.com",
    active: index !== 5,
  }));
  const openings = [
    "Frontend Developer",
    "Product Analyst",
    "UX Designer",
    "Operations Associate",
    "ML Engineer",
  ].map((title, index) => ({
    id: "opening-" + index,
    title,
    companyId: companies[index].id,
    location: companies[index].city,
    type: index % 2 ? "Full-time" : "Internship",
    mode: index % 2 ? "Hybrid" : "On-site",
    description: "Join the " + companies[index].name + " team as a " + title + ".",
    deadline: day(index + 10),
    eligibility: "2027 and 2028 batches",
    status: index === 4 ? "Draft" : "Published",
  }));
  const applications = candidates.map((name, index) => {
    const status = [
      "Submitted",
      "Verified",
      "Shortlisted",
      "Interview",
      "On hold",
      "Rejected",
      "Needs review",
      "Submitted",
      "Interview",
      "Shortlisted",
      "Submitted",
      "Verified",
    ][index];
    const date = day(-[0, 0, 1, 1, 1, 2, 3, 3, 4, 4, 5, 6][index]);
    const history = [{ status: "Submitted", date }];
    if (status !== "Submitted") history.push({ status, date: day(0) });
    return {
      id: "application-" + index,
      name,
      openingId: openings[index % 4].id,
      date,
      status,
      history,
      email: "student" + index + "@example.com",
      batch: index % 2 ? "2027" : "2028",
      branch: ["CSE", "ECE", "ME"][index % 3],
      cgpa: (9.3 - index / 10).toFixed(1),
      eligibility: index === 6 ? "Pending" : "Eligible",
      reason: index === 6 ? "Transcript requires verification." : "Branch and batch match this opening.",
    };
  });
  const interviews = [3, 8].map((index, i) => ({
    id: "interview-" + i,
    applicationId: applications[index].id,
    round: i ? "HR discussion" : "Technical round",
    time: day(1 + i) + "T" + (i ? "14:00" : "10:30"),
    mode: "In person",
    venue: "EDC Room " + (i + 1),
    instructions: "Bring your student ID.",
    status: "Scheduled",
  }));
  return withSampleProfiles({ companies, openings, applications, interviews });
}
