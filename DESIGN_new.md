Platform 10 Design System
01. Brand foundation
Brand personality

Platform 10 = fast, precise, calm, trustworthy.

The visual language should feel:

Modern SaaS + Indian railways + AI assistant

Avoid making it look like a traditional IRCTC clone. The interface should feel more like a polished AI product where the railway context appears through small details.

Core colors
Token	Color	Usage
navy-950	#061326	Primary background, hero
navy-900	#0A1B35	Dark surfaces
navy-800	#102744	Buttons, active states
navy-700	#1A365D	Secondary controls
slate-900	#182338	Main text
slate-600	#59677D	Secondary text
slate-400	#96A1B3	Placeholder / tertiary text
slate-200	#DDE3EC	Borders
slate-100	#F4F7FA	Subtle surfaces
white	#FFFFFF	Cards / primary surfaces
saffron-500	#FF7A00	Primary accent
saffron-400	#FF941F	Hover / highlights
saffron-100	#FFF0DF	Accent background

The important rule: saffron is an accent, not the brand's wallpaper. Most of the interface stays navy, white and slate.

02. Gradient system

Unlike the first version, gradients can give Platform 10 some of that Lovable-style visual energy.

Use them sparingly.

Hero gradient
background:
  radial-gradient(
    circle at 50% 100%,
    rgba(255, 122, 0, 0.18),
    transparent 38%
  ),
  radial-gradient(
    circle at 15% 65%,
    rgba(38, 91, 180, 0.28),
    transparent 40%
  ),
  #061326;
Accent glow
linear-gradient(
  135deg,
  #FF7A00 0%,
  #FF9D32 100%
);
Important constraint

No rainbow gradients, purple gradients or overly colorful glassmorphism.

The gradient should feel like light moving through a dark railway platform, not a gaming website.

03. Typography

I'd use Inter or Geist.

My preference:

Geist for a more contemporary product feel.

Type scale
Token	Size	Weight	Line height
Display XL	72px	650	0.98
Display L	60px	650	1.0
H1	48px	650	1.05
H2	36px	600	1.1
H3	24px	600	1.2
Body L	18px	400	1.5
Body	16px	400	1.5
Body S	14px	450	1.45
Caption	12px	500	1.4
Hero

The hero headline should be 60 to 72px desktop.

Example:

Say where you’re going.
We’ll have it ready for 10:00.

Make 10:00. the saffron emphasis.

Don't bold every word. The hierarchy comes from scale + one accent.

04. Spacing system

Use an 8px base system.

4   micro
8   xs
12  sm
16  md
24  lg
32  xl
48  2xl
64  3xl
80  4xl
96  5xl
128 6xl

Common patterns:

Navbar height        80px
Hero top padding     72px
Hero section         720-820px
Card padding         24px
Large card padding   32px
Button height        44-52px
Chip height          36px
Input height         64-72px
05. Grid

Desktop:

Max width: 1280px
Side padding: 32px
12-column grid
Column gap: 24px

Hero content:

Headline max-width: 900px
Subtitle max-width: 700px
Prompt max-width: 1140px

The generous width is important to achieve that Lovable-style breathing room.

06. Navigation
Desktop
[10 PLATFORM 10]     How it works   Why fair   Live Tatkal   Routes   Pricing   Safety

                                                    Log in  [Get started →]

Height:

80px

Logo:

[10] PLATFORM 10
    Fair Tatkal. On time.
Navigation styling

Text:

14-15px
500 weight

Default:

slate-300

Hover:

white

CTA:

navy-950 background?

Actually for Platform 10 I'd make the primary CTA saffron, giving the header one obvious action:

Get started →

with 12px radius.

07. Buttons
Primary
Background: #FF7A00
Text: #FFFFFF
Height: 48px
Padding: 0 20px
Radius: 12px
Weight: 600

Hover:

#FF941F
Dark primary
Background: #0A1B35
Text: white

Useful for the conversational submit arrow.

Secondary

White surface:

background: white
border: 1px solid #DDE3EC
color: #182338
Ghost

No border.

Useful in navigation.

08. The conversational travel box

This is the hero's main component and arguably the most important component in the entire system.

Container
Background: rgba(255,255,255,.96)
Border: 1px solid rgba(255,255,255,.7)
Radius: 24px
Shadow: 0 20px 60px rgba(0,0,0,.14)

Desktop:

Height ≈ 290px

Structure:

┌─────────────────────────────────────────────────────────┐
│                                                         │
│  Type or speak in English, Hindi, or Gujarati            │
│                                                         │
│  Ask for a journey, trains, classes, times...     🎙 → │
│                                                         │
│  +                                                      │
│─────────────────────────────────────────────────────────│
│  Try an example:                                        │
│  [Mumbai → Surat] [Ahmedabad → Delhi] ... [Passengers+]│
└─────────────────────────────────────────────────────────┘
Prompt

Placeholder:

Ask for a journey, trains, classes, times, or Tatkal tips...

Font:

22px

Color:

slate-400

Language hint
Type or speak in English, Hindi, or Gujarati

Use 14px.

Highlight the languages very subtly.

09. Prompt controls
Mic

Circular/soft icon button.

44 × 44
border: 1px solid slate-200
background: white

When recording:

Saffron ring
Saffron mic
subtle pulse
Submit

This should be the strongest control inside the box.

52 × 52
circle
navy background
white arrow

Hover:

translateX(2px)
shadow

That tiny movement makes the product feel alive.

10. Journey chips

Chips are intentionally understated.

Height: 36px
Radius: 999px
Padding: 0 14px

Background: #FFFFFF
Border: #DDE3EC

Example:

🚆 Mumbai to Surat
🚆 Ahmedabad to Delhi
🚆 Vadodara to Udaipur
🚆 Pune to Nagpur

Hover:

border → navy
background → slate-100

Avoid colorful chips.

11. Passenger selector
[ 👥  Add passengers   + ]

This is slightly more prominent than normal chips because it's part of the journey setup.

Use:

height: 40px
radius: 999px
border: 1px solid slate-200
font-weight: 550
12. Tomorrow-only Tatkal badge

This is a great Platform 10-specific brand element.

┌──────────────────────────────┐
│ ◷  TOMORROW-ONLY TATKAL      │
└──────────────────────────────┘

Styling:

border: 1px solid rgba(255,122,0,.25)
background: rgba(255,122,0,.06)
color: #FF7A00
radius: 999px
height: 40px

This should feel like a product mode, not a marketing banner.

13. Trust strip

Directly below the conversational box:

0 CAPTCHAs at 10:00   │   1 tap to book   │   Exact 1:1

Use icons + typography rather than cards.

Example:

Shield

0 CAPTCHAs at 10:00

Lightning

1 tap to book

Target

Exact 1:1

Styling
Icon: 22px
Label: 16px / 600
Color: navy
Divider: slate-200

The trust strip should almost disappear into the page visually. It supports the product rather than competing with the hero.

14. Card system

Three levels:

Level 1
white
border
shadow-sm
radius-16
Level 2
white
border
shadow-md
radius-20
Level 3

Used for hero/input surfaces:

white
shadow-xl
radius-24

Avoid excessive floating cards. Lovable's aesthetic works because there is lots of whitespace between relatively few surfaces.

15. Border radius

Platform 10 should have a slightly softer SaaS aesthetic.

Button       12px
Input        16px
Card         20px
Hero card    24px
Chip         999px
Avatar       999px
16. Iconography

Use Lucide.

Stroke:

1.75px / 2px

Preferred icons:

Mic
ArrowRight
TrainFront
Users
ShieldCheck
Zap
Target
Clock3
Plus
ChevronDown

Icons should generally be outline, not filled.

17. Motion

This is where the interface can get surprisingly premium.

Micro interactions
Button hover       150ms
Chip hover         150ms
Card hover         200ms
Page entrance      500ms

Use:

ease-out
Hero animation

Very subtle.

The navy background can have slow-moving blurred light, but almost imperceptibly.

Think:

dark navy
     ↓
soft blue light
     ↓
warm saffron glow

No aggressive blobs bouncing around.

Submit interaction

Arrow:

→

On hover:

→  →

Essentially a 2px translation.

Tiny detail, big personality.

18. Responsive behavior
Desktop
Hero headline: 72px
Prompt: 1140px
Navbar: full
Tablet
Headline: 52px
Prompt: 90% width
Navbar items compressed
Mobile
Headline: 40px
Line-height: 1.05

Prompt:
single-column

Example chips:
horizontal scroll

Trust strip:
stack vertically

Mobile hero should become:

Tomorrow-only Tatkal

Say where you're going.
We'll have it ready for
10:00.

AI travel discovery...

┌───────────────────────┐
│ Ask anything...       │
│                       │
│              🎙   →  │
│                       │
│ +                     │
├───────────────────────┤
│ Mumbai → Surat        │
│ Ahmedabad → Delhi     │
└───────────────────────┘
19. Figma variable structure

I'd structure the actual Figma file like:

Platform 10
│
├── Foundations
│   ├── Colors
│   ├── Typography
│   ├── Spacing
│   ├── Radius
│   ├── Shadows
│   └── Icons
│
├── Components
│   ├── Navigation
│   ├── Buttons
│   ├── Input
│   ├── PromptBox
│   ├── JourneyChip
│   ├── PassengerSelector
│   ├── TatkalBadge
│   ├── TrustItem
│   └── Dividers
│
├── Patterns
│   ├── Hero
│   ├── SearchExperience
│   └── TrustStrip
│
└── Pages
    ├── Landing
    ├── Search
    └── Booking
20. The visual recipe

The Platform 10 look can basically be summarized as:

        DARK NAVY
           +
    HUGE TYPOGRAPHY
           +
      WHITE SURFACE
           +
      SAFFRON ACCENT
           +
   VERY SOFT GRADIENT GLOW
           +
     LARGE ROUNDED UI
           +
      LOTS OF WHITESPACE
           +
    TINY RAILWAY DETAILS