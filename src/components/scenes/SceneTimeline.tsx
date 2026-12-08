import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Sparkles, Heart } from 'lucide-react';
import { BackButton } from '../BackButton';

interface SceneTimelineProps {
  onNext: () => void;
  onBack?: () => void;
}

interface TimelineEvent {
  date: string;
  title: string;
  description: string;
  isToday?: boolean;
}

const timelineData: TimelineEvent[] = [
  {
    date: "19 Aug | Wed | Afternoon",
    title: "The Invitation That Almost Wasn't",
    description: "My family's invitation reached our that afternoon. A few hours later, they said yes to visiting you — a small window that changed everything."
  },
  {
    date: "20 Aug | Thu | 6:00 PM",
    title: "Alhamdulillah",
    description: "Aunt showed me your photo before Maghrib — light green clothes, smiling. One word left me: Alhamdulillah."
  },
  {
    date: "20 Aug | Thu | 8:00 PM",
    title: "Too Fast to Be Ordinary",
    description: "Your father and mama came to meet me the same evening. Rare, fast, and it felt like fate was in a hurry."
  },
  {
    date: "22 Aug | Sat | 6:00 PM",
    title: "Nervous and Beautiful",
    description: "Second visit, second photo — dark green, a little nervous, still smiling. Exactly as beautiful as I'd imagined."
  },
  {
    date: "29 Aug | Sat",
    title: "The Decision Before the Knowing",
    description: "We got engaged. Before we'd even spoken, I decided to hold your hand forever — like the boy in your favorite movie Saiyara."
  },
  {
    date: "31 Aug | 5:19 PM",
    title: "Walaikum Asalam",
    description: "Our first words. I said Assalamu alaikum. You said Walaikum asalam. Then you vanished in 3-4 message"
  },
  {
    date: "1 Sept | 12:15 PM",
    title: "The Day You Came Back",
    description: "You messaged first — \"Assalamu alaikum, khairiyat?\" That's how it really began."
  },
  {
    date: "4 Sept",
    title: "First Faces",
    description: "We exchanged photos for the first time. Simple, but it felt big."
  },
  {
    date: "7 Sept",
    title: "The Promise",
    description: "We confessed — promised to stay with each other forever. Our first real vow."
  },
  {
    date: "13 Sept",
    title: "Munnar",
    description: "Away in the hills, I realized I missed you. Not the idea of you — you."
  },
  {
    date: "14 Sept",
    title: "Mehndi",
    description: "Saw our engagement mehndi still on your hand. Proof this was real."
  },
  {
    date: "15 Sept",
    title: "The First Voice",
    description: "Woke up to your voice note — \"Assalamu alaikum.\" First thing I heard that day."
  },
  {
    date: "16 Sept",
    title: "Stone, Paper, Ludo",
    description: "Our first games together. I won round one, you won round two. Both of us happy either way."
  },
  {
    date: "21 Sept",
    title: "You Missed Me",
    description: "You said it first this time — that you missed me. I read it more times than I'll admit."
  },
  {
    date: "23 Sept | 03:07 PM",
    title: "Till Infinity (His Confession)",
    description: "At 03:07 PM, Waqas gave his unconditional vow: \"I LOVE YOU.. no matter what.. fovervee and ever and ever till infinity.. Inshallah.. that will be my dua..\""
  },
  {
    date: "27 Sept | 12:51 PM",
    title: "Jaan Bhi Lagadun (Her Confession)",
    description: "At 12:51 PM, Shajer gave her whole soul: \"I LOVE YOU SOOOOOO DAMMNNN MUCH....... 🖤❤💞ki mein apni jaan bhi lagadun aap pe.....\""
  },
  {
    date: "28 Sept | 05:01 AM",
    title: "The Call (For Fajr)",
    description: "At 5:01 AM on Monday, Shajer called his phone for the very first time — ringing three times just to wake him up for Fajr prayer."
  },
  {
    date: "28 Sept | 01:11 PM",
    title: "The Song (His Voice)",
    description: "At 01:11 PM on Monday, Waqas sang his favorite song for the first time for Shajer — celebrating 1 month after engagement."
  },
  {
    date: "30 Sept | 11:01 PM",
    title: "The First Promise",
    description: "At 11:01 PM, Waqas made his eternal promise: \"i Choose you.. over everything.. ONLY YOU Hameshakeliye.. if life give me 1000 more time to relive i will choose you.\" Shajer replied: \"so do i... inshallah...\""
  },
  {
    date: "07 Oct | 10:58 PM",
    title: "The First Facetime",
    description: "Shajer made her first Facetime call. Waqas didn't answer or decline — \"mann nahi kar raha tha decline karne ka bina wajah\". When she playfully asked if he'd decline in future, it became their sweetest memory."
  },
  {
    date: "19 Oct | 7:00 PM",
    title: "The Apart (190 KM)",
    description: "The first time 190 KM apart — from Ambur house to Chennai house till marriage. She cried as he left, maybe for the very first time. Past midnight, delayed by parking after driving, a quiet 'Good night' carried the heaviest love while she waited up."
  },
  {
    date: "21 Oct | 11:00 PM",
    title: "The Ego (Our Sacred Pact)",
    description: "At 11:00 PM, Shajer asked for a sacred promise: never to go to sleep with an argument, and never to stay angry without talking — in our story, ego will always bow down to love."
  },
  {
    date: "26 Oct",
    title: "The Shameless (Could be us..?)",
    description: "The first time talking intimate, unfiltered, and playfully shameless — exchanging kiss reels with teasing smiles. Someone asked \"could be us..?\" and both whispered \"Ameen ❤️\"."
  },
  {
    date: "29 Oct | Fajr",
    title: "The Talk (Dawn Salaam)",
    description: "The very first time speaking on call — just a few precious seconds of \"Salaaam\" when waking each other for Fajr. 3 brief calls at dawn with nothing but the purest greeting."
  },
  {
    date: "29 Oct | 11:00 AM",
    title: "The Emoji (Kiss Across 190 KM)",
    description: "At 11:00 AM, the first time exchanging blowing kiss emojis across the distance — bridging the kilometers with sweet intimacy and blushing hearts."
  },
  {
    date: "31 Oct",
    title: "The Commitment (First & Last Love)",
    description: "After a day of trials turned to peace, a sacred pact was signed: never to bury pain in silence. One soul bound across all odds — each other's first and last love, where nothing in this world matters more than the person you love."
  },
  {
    date: "1 Nov | 00:00",
    title: "The Dirty Talk (15 Mins to 38 Mins)",
    description: "At midnight, asking for 'just 15 more minutes' before sleep — which blossomed into 38 minutes of sweet, shy whispers of kisses on forehead, lips, cheeks, eyebrows, nose, hand, and an unbroken virtual embrace. When asked if she felt something, her heart whispered: 'bohott kuch ❤️🤗'."
  },
  {
    date: "1 Nov | 7:10 AM",
    title: "The Love U (Her Voice Saying 'I Love You')",
    description: "At 5:35 AM Fajr, Waqas whispered 'I LOVE U' on call. At 7:10 AM, she called back unexpectedly — gathering all her shy courage just to say: 'Assalamu alaikum... I Love You' before smiling and hanging up. A 14-second call that touched his soul and left both hearts blushing endlessly."
  },
  {
    date: "5 Nov | Morning",
    title: "Wake Up Jaana (Our First Real Words)",
    description: "Beyond the sacred 'Assalamu alaikum' and whispers of 'Love you', today was the day we truly spoke for the very first time. Drifting in half-sleep, I softly whispered 'miss you'... and across the morning, your sweet voice gently melted my heart: 'Wake up Jaana.' A moment so tender it felt like time itself paused to listen."
  },
  {
    date: "06 Nov | Friday | 9:22 AM",
    title: "The Conversation (1 Hour 6 Minutes)",
    description: "For months, we avoided talking before marriage — living only on missed rings and calls of seconds. But this Friday morning at 9:22 AM, the silence dissolved into our very first long conversation. She is the shyest person in the world, yet for 1 hour and 6 minutes, time melted away effortlessly as her voice filled my entire morning with warmth and comfort."
  },
  {
    date: "08 Nov | Midnight",
    title: "The Midnight Call (More Than 3 Hours)",
    description: "For the first time in our history, we had a late-night midnight conversation that lasted more than 3 hours — from 10:20 PM past 1:27 AM. Having intentionally avoided talking before marriage, going from missed calls and seconds-long rings to her calling back at 12:06 AM for another 1 hour 21 minutes felt like a miracle. She is the shyest person in the world, yet in the quiet of midnight, her voice found its safest home with me."
  },
  {
    date: "09 Nov | Monday",
    title: "More Than Salaam (Our Story in Pages)",
    description: "The locked gift finally opened, and 'More Than Salaam' went live — our entire journey written and illustrated as a book just for you. Every chapter from the August afternoon that almost wasn't, to the green dress before Maghrib, the 190 kilometers of longing, the Fajr rings, and our shyest whispers was turned into pages you could hold and read — proof that what began with a simple 'Assalamu alaikum' was always destined to become our forever."
  },
  {
    date: "11 Nov – 14 Nov",
    title: "The Office Visit (From 190 KM to 620 KM)",
    description: "My first office trip to Hyderabad since we became each other's — stretching the distance between us from 190 KM to 620 KM before returning to Chennai on 14 Nov. Even with a busy schedule and zero network inside the office, I kept hopping around outside just to catch a bar of signal for a glimpse of you. Every morning you woke me up for office, worried if I ate on time, and stayed restless until I reached safely — caring for me just like my Ammi. Though our talks were shorter, our love grew deeper than ever."
  },
  {
    date: "15 Nov | 11:00 AM",
    title: "The Contract (Never Give Up On Each Other)",
    description: "During a morning conversation about guarding the sacred privacy of our talks even from parents, Waqas named the one heavy, unthinkable fear of parting ways — not realizing how deeply that single dreaded word would pierce her heart. Tears welled up in Shajer's eyes at the mere thought of how he could utter such a heavy word over something so small, while Waqas only spoke out of fear of even a 0.00001% risk to what they share. From those tears, we sealed our Forever Contract with our fingerprints — vowing never to give up on each other."
  },
  {
    date: "15 Nov | 11:00 PM",
    title: "The Moon (You Asked for the Moon)",
    description: "At 11:00 PM, I told you that I love you so much that if you ever asked me for the moon, I would bring even that down for you. Jokingly, you replied 'YES' — and so I built a little universe where your own moon carries 'SHAJER' engraved across its surface, filled with love notes, our special dates, and eternal promises hidden inside its craters."
  },
  {
    date: "21 Nov | 1:00 AM",
    title: "The Intense (1:00 AM Whispers)",
    description: "In the quiet stillness of 1:00 AM on a phone call, our usually gentle and modest conversation softened into something deeply intimate for the very first time. Closing my eyes, I voiced over every tender kiss across the line — over your eyes, nose, cheeks, neck, back, stomach, and quiet moments beyond words — while you listened deeply and shyly in breathless silence, turning simple words into an unforgettable closeness."
  },
  {
    date: "24 Nov 2026",
    title: "The Video Call (The First Time We Saw Each Other)",
    description: "We had planned our first video call, but right at that moment a guest arrived at your home. We promised each other we would try again later that day. When you finally messaged that you were free, WhatsApp brought our faces together for the first time. The first call lasted only a little while: we exchanged Salaam, and then—whether from nerves or some mystery neither of us could explain—the call disconnected. We called again, this time saving a screenshot as a little keepsake, then called a third time just to take one proper picture. It was only minutes between those calls, but neither heart seemed ready to say goodbye. And on that third call, looking into each other's eyes, we said I love you for the first time face to face. You blushed. I pretended I hadn't heard you, just so I could hear you say it once more. You said it twice. I heard every bit of it. Some moments are too precious to let happen only once."
  },
  {
    date: "08 Dec 2026 | 1:00 AM",
    title: "The More Extreme (Her Shyest Yes)",
    description: "During a late-night phone call after I teased her with a sweet reel, I told her real love knows no limits. When I asked my shy, modest girl to pick between No Extreme, Extreme, and More Extreme, she blushed and whispered softly: 'I love you, so I pick Option C — More Extreme.' A moment of pure love with zero walls between us."
  },
  {
    date: "Today",
    title: "Still Writing",
    description: "One month in, and it already feels bigger than that. More memories coming — starting with 31st December.",
    isToday: true
  }
];

export function SceneTimeline({ onNext, onBack }: SceneTimelineProps) {
  const hapticTap = () => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([15, 30, 15]);
    }
  };

  return (
    <div className="flex flex-col items-center justify-start md:justify-center w-full max-w-3xl mx-auto text-center px-2 sm:px-4 md:px-8 py-2 sm:py-4 md:py-6 min-h-full my-auto">
      <motion.div 
        className="glass-panel w-full p-4 sm:p-6 md:p-12 relative flex flex-col h-[82vh] max-h-[82vh] min-h-[400px] sm:min-h-[520px]"
        whileHover={{ rotateX: 1, rotateY: -1 }}
        transition={{ type: "spring", stiffness: 100, damping: 30 }}
      >
        <BackButton onBack={onBack} />
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          className="flex flex-col items-center shrink-0 mb-3 sm:mb-6"
        >
          <Sparkles className="w-6 h-6 sm:w-8 sm:h-8 text-gold-light mb-2 sm:mb-3 drop-shadow-[0_0_8px_rgba(232,180,200,0.6)]" />
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-heading text-white text-shadow-elegant shimmer-text tracking-[0.2em] uppercase">
            OUR TIMELINE
          </h1>
          <p className="font-heading italic text-white/80 text-xs sm:text-sm md:text-base mt-1 tracking-wide">
            a story fate kept rewriting until it got us right
          </p>
        </motion.div>

        {/* Scrollable Timeline */}
        <div 
          className="flex-1 min-h-[180px] overflow-y-auto px-2 sm:px-4 md:px-6 custom-scrollbar scroll-smooth text-left"
        >
          <div className="py-2 sm:py-4 max-w-2xl mx-auto">
            <div className="relative border-l-2 border-white/20 pl-4 sm:pl-6 ml-3 sm:ml-4 space-y-6 sm:space-y-8 my-2">
              {timelineData.map((event, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, x: -15 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 + index * 0.08, duration: 0.6 }}
                  className="relative group"
                >
                  {/* Timeline Dot */}
                  {event.isToday ? (
                    <div className="absolute -left-[23px] sm:-left-[31px] top-1.5 flex items-center justify-center">
                      <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-gold-light flex items-center justify-center animate-pulse drop-shadow-[0_0_8px_rgba(232,180,200,0.9)]">
                        <Heart className="w-2.5 h-2.5 text-rose-900" fill="currentColor" />
                      </div>
                    </div>
                  ) : (
                    <div className="absolute -left-[21px] sm:-left-[29px] top-2 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-white/70 ring-2 ring-white/20 group-hover:bg-gold-light group-hover:ring-gold-light/40 transition-colors" />
                  )}

                  {/* Content Card */}
                  <div className={`rounded-xl p-3.5 sm:p-5 transition-all ${
                    event.isToday 
                      ? 'bg-white/15 border border-gold-light/40 shadow-[0_0_20px_rgba(232,180,200,0.2)]' 
                      : 'bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20'
                  }`}>
                    {/* Date Badge */}
                    <div className="mb-2">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-sans tracking-wider uppercase font-medium ${
                        event.isToday 
                          ? 'bg-gold-light/25 border border-gold-light/40 text-gold-light font-semibold' 
                          : 'bg-white/10 border border-white/15 text-white/90'
                      }`}>
                        {event.date}
                      </span>
                    </div>

                    {/* Event Title */}
                    <h3 className="font-heading text-base sm:text-lg md:text-xl text-white font-semibold tracking-wide drop-shadow-sm">
                      {event.title}
                    </h3>

                    {/* Event Description */}
                    <p className="font-sans text-sm sm:text-base text-white/85 leading-relaxed font-light mt-1.5">
                      {event.description}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Navigation */}
        <motion.div
          className="shrink-0 mt-3 sm:mt-6 pt-2 sm:pt-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1, duration: 1 }}
        >
          <motion.button
            onClick={() => {
              hapticTap();
              onNext();
            }}
            className="px-6 py-2.5 sm:px-8 sm:py-4 glass-button text-white rounded-full font-medium text-sm sm:text-base md:text-lg transition-all inline-flex items-center gap-2 min-h-[44px]"
            whileHover={{ scale: 1.05, boxShadow: "0 0 25px rgba(255,255,255,0.4)" }}
            whileTap={{ scale: 0.9, boxShadow: "0 0 40px rgba(255,255,255,0.8)" }}
          >
            Continue to Promise <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </motion.button>
        </motion.div>
      </motion.div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.05);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.3);
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.5);
        }
      `}</style>
    </div>
  );
}
