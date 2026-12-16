import type { ReactNode } from "react";

export type InstructionStep = {
  title: string;
  description?: string;
  bullets?: ReactNode[];
  image: string;
  imageAlt: string;
};

export const INSTRUCTION_STEPS: InstructionStep[] = [
  {
    title: "Step 1: Open the SNAPpad",
    description: "Use the easy-tear tab to open the SNAPpad.",
    image: "/tdcs/step1_open_snappad.png",
    imageAlt: "Open the SNAPpad using the easy-tear tab.",
  },
  {
    title: "Step 2: Attach the SNAPpad to the tDCS cap",
    bullets: [
      "Take the tDCS cap out of the bag.",
      "Attach the sponge to the tDCS cap snap connector using the metal end of the sponge.",
      "There are 2 snap connectors on the cap, so 2 sponges will be used.",
    ],
    image: "/tdcs/step2_attach_snappad_cap.png",
    imageAlt: "Attach the SNAPpad sponges to the tDCS cap snap connectors.",
  },
  {
    title: "Step 3: Ensure the sponges are placed properly",
    bullets: [
      "Ensure the circular sponge retainers are matched with the circular holes in the tDCS cap.",
    ],
    image: "/tdcs/step3_sponges_placed.png",
    imageAlt: "Sponges aligned with circular retainers on the tDCS cap.",
  },
  {
    title: "Step 4: Wear the cap",
    bullets: [
      "Wear the strap on the back of your head.",
      "Each sponge should be located on its designated location (top of the head and front of the head).",
      "A white triangle next to the “front” sponge should be pointed down towards the nose.",
    ],
    image: "/tdcs/step4_wear_cap.png",
    imageAlt: "Participant wearing the tDCS cap in the correct position.",
  },
  {
    title: "Step 5: Connect the cap and tDCS remote",
    bullets: [
      "Connect the red wire into the red port.",
      "Connect the black wire into the black port.",
    ],
    image: "/tdcs/step5_connect_cap_remote.png",
    imageAlt: "Red and black wires connected from cap to tDCS remote.",
  },
  {
    title: "Step 6: Turn on the tDCS remote",
    bullets: [
      "Hold the power button for 5 seconds to turn on the tDCS remote.",
      "Press any key to get to the main menu.",
      "Choose option 1 for stimulation.",
    ],
    image: "/tdcs/step6_turn_on_remote.png",
    imageAlt: "Turning on the tDCS remote and selecting stimulation.",
  },
  {
    title: "Step 7: Check stimulation quality",
    bullets: [
      "The remote will now tell you the connection quality of the sponge with your head.",
      "There are 3 possible readings: poor, moderate, and good.",
      "Ensure the stimulation quality is either moderate or good to continue.",
      "Once it is either moderate or good, press the # key.",
    ],
    image: "/tdcs/step7_check_quality.png",
    imageAlt: "Remote showing stimulation connection quality.",
  },
  {
    title: "Step 8: What to do if connection quality is poor",
    bullets: [
      "If connection quality is poor, move hair from under the sponge out.",
      "This will increase the area of contact between the skin and sponge.",
    ],
    image: "/tdcs/step8_poor_quality_hair.png",
    imageAlt: "Adjusting hair under the sponge to improve connection quality.",
  },
  {
    title: "Step 9: Enter the unique DOS code",
    bullets: [
      "Today’s Code is automatically assigned to you.",
      "Enter the 6-digit code followed by the # key (e.g. 123456#).",
    ],
    image: "/tdcs/step9_enter_dos_code.png",
    imageAlt: "Entering a unique 6-digit DOS code on the remote.",
  },
  {
    title: "Step 10: Start the stimulation",
      bullets: [
        "A blue box should now appear. Press any key to continue.",
        "You should now see a 20-minute timer appear.",
        "This is how you know the stimulation is proceeding properly.",
        <strong key="contact-warning">
          If the stimulation suddenly stops, fails to operate, or if you are prompted to restart the session with a new
          code, please contact the study team immediately before proceeding.
        </strong>,
      ],
      image: "/tdcs/step10_start_stimulation.png",
      imageAlt: "Remote showing a 20-minute stimulation timer.",
    },
  {
    title: "Step 11: End the stimulation",
    bullets: [
      "A blue box will appear once the 20-minute timer counts down to 0.",
      "Press any button EXCEPT the power button to turn the remote off.",
    ],
    image: "/tdcs/step11_end_stimulation.png",
    imageAlt: "Screen showing that stimulation has ended.",
  },
];

