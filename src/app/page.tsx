"use client";

import Link from "next/link";
import Image from "next/image";
import { Icon, useVelix } from "@/components/site-chrome";
import { showSiteSplash } from "@/components/site-splash";

const programs = [
  {
    number: "01",
    title: "Learn by doing, together.",
    description: "Join a guided, hands-on session and put new ideas to work alongside a community of curious learners.",
    href: "/interactive",
    action: "Explore interactive training",
    tone: "program-card-blue",
    icon: "users",
    image: "https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=900&q=85",
    imageAlt: "مدرب يشرح لمجموعة من المتدربين",
  },
  {
    number: "02",
    title: "Build skills that travel.",
    description: "Follow a clear learning path, revisit each lesson, and keep moving forward on your own schedule.",
    href: "/online",
    action: "Browse online training",
    tone: "program-card-cream",
    icon: "play",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=85",
    imageAlt: "متعلم يتابع تدريباً عبر الحاسوب",
  },
];

export default function Home() {
  const { isArabic } = useVelix();

  return (
    <main id="main-content">
      <section className="hero-section">
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="hero-kicker"><span>VELIX</span>{isArabic ? "للتدريب والتأهيل المهني" : "Professional training and qualification"}</p>
            <h1>
              {isArabic
                ? <><span className="hero-typing-line">مستقبلك المهني</span><br /><span className="hero-heading-accent hero-typing-line hero-typing-second">يبدأ من هنا!!</span></>
                : <><span className="hero-typing-line">Your professional future</span><br /><span className="hero-heading-accent hero-typing-line hero-typing-second">starts here!!</span></>}
            </h1>
            <p className="hero-description">
              {isArabic
                ? "طوّر مهاراتك، واكتسب خبرات تصنع مستقبلك المهني"
                : "Develop your skills and gain experience that shapes your professional future."}
            </p>
            <div className="hero-actions">
              <Link className="button hero-primary-action" href="/interactive" onClick={showSiteSplash}>
                <span className="hero-action-icon"><Icon name="users" size={18} /></span>
                <span>{isArabic ? "تدريب تفاعلي" : "Interactive training"}</span>
              </Link>
              <Link className="button button-outline hero-secondary-action" href="/online" onClick={showSiteSplash}>
                <span className="hero-action-icon"><Icon name="play" size={18} /></span>
                <span>{isArabic ? "تدريب أونلاين" : "Online training"}</span>
              </Link>
            </div>
            <ul className="hero-highlights">
              <li><Icon name="check" size={15} />{isArabic ? "ورش عملية مع مدربين" : "Hands-on guided sessions"}</li>
              <li><Icon name="check" size={15} />{isArabic ? "دروس مرتبة ومرفقات" : "Organized lessons and resources"}</li>
              <li><Icon name="check" size={15} />{isArabic ? "متابعة تقدمك خطوة بخطوة" : "Progress you can follow"}</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="programs-section section-pad" id="programs">
        <div className="section-heading-row">
          <div className="section-heading-main">
            <p className="eyebrow"><span className="eyebrow-dot" />{isArabic ? "مسارات التدريب" : "TRAINING TRACKS"}</p>
            <h2 className="section-title">{isArabic ? <>نقدّم <span className="programs-title-accent">لك</span></> : <>What we <span className="programs-title-accent">offer</span></>}</h2>
          </div>
        </div>
        <div className="program-grid">
          {programs.map((program) => (
            <article className={`program-card ${program.tone}`} key={program.number}>
              <div className="program-image">
                <Image
                  src={program.image}
                  alt={program.imageAlt}
                  fill
                  sizes="(max-width: 720px) 100vw, (max-width: 1100px) 50vw, 600px"
                />
                <span className="program-icon"><Icon name={program.icon} size={22} /></span>
              </div>
              <div className="program-content">
                <span className="program-number" aria-hidden="true">{program.number}</span>
                <h3>{isArabic ? (program.number === "01" ? "تدريب تفاعلي" : "تدريب أونلاين") : program.title}</h3>
                <p className="program-description">{isArabic ? (program.number === "01" ? "تدريب عملي مع مدرب متخصص، لتكتسب خبرة وتطبّق مهاراتك بما يتوافق مع سوق العمل." : "تدريب تكميلي للتدريب التفاعلي، يتضمن مرفقات تطبيقية ومهام عملية تحاكي بيئة العمل الفعلية، مع تسليمات تعزز الخبرة المهنية وتربط المعرفة بالتطبيق داخل الشركات.") : program.description}</p>
                <Link href={program.href} className="program-link" aria-label={isArabic ? "معرفة المزيد" : program.action} onClick={showSiteSplash}>
                  <span>{isArabic ? "معرفة المزيد" : program.action}</span>
                  <Icon name="arrow" size={17} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="about-section" id="about">
        <div className="about-head">
          <div>
            <h2 className="section-title about-title">{isArabic ? <>من <span className="about-title-accent">نحن</span></> : <>About <span className="about-title-accent">us</span></>}</h2>
          </div>
          <div className="about-copy">
            <p className="about-claim">{isArabic ? <>نؤمن ببناء كفاءات مهنية تواكب تطورات سوق العمل <span className="heading-blue">وتصنع أثرًا حقيقيًا.</span></> : <>Big possibilities begin with a <span className="heading-blue">small first step.</span></>}</p>
            <p className="about-description">{isArabic ? "في Velix، نمنح طلاب الجامعات والخريجين مساحة عملية يتعلّمون فيها مهارات واقعية، ويحوّلون معرفتهم إلى قدرة، بخطوات ملموسة. تقربهم إلى طموحهم المهني." : "At Velix, university students and graduates find room to practice real skills, turn curiosity into capability, and transform ambition into meaningful progress."}</p>
          </div>
        </div>
        <div className="about-board">
          <div className="about-principles">
            <div><span>01</span><p>{isArabic ? "تعلّم عملي" : "Practice-first"}</p></div>
            <div><span>02</span><p>{isArabic ? "تقدّم واضح" : "Visible progress"}</p></div>
            <div><span>03</span><p>{isArabic ? "دعم مستمر" : "Ongoing support"}</p></div>
          </div>
          <div className="about-side-note">{isArabic ? "مهارات عملية. أثر حقيقي." : "PRACTICAL SKILLS. REAL MOMENTUM."}</div>
        </div>
      </section>
    </main>
  );
}
