const attendeeInput = document.getElementById("attendeeId");
const checkinButton = document.getElementById("checkinBtn");

const readyState = document.getElementById("readyState");
const processingState = document.getElementById("processingState");
const successState = document.getElementById("successState");
const errorState = document.getElementById("errorState");

const processingMessage = document.getElementById("processingMessage");
const processingIcon = document.getElementById("processingIcon");

const stepIdentity = document.getElementById("stepIdentity");
const stepQueue = document.getElementById("stepQueue");
const stepPrinter = document.getElementById("stepPrinter");

const successName = document.getElementById("successName");
const successMessage = document.getElementById("successMessage");

const errorTitle = document.getElementById("errorTitle");
const errorMessage = document.getElementById("errorMessage");

const returnBtn = document.getElementById("returnBtn");
const errorReturnBtn = document.getElementById("errorReturnBtn");

let pollingTimer = null;
let currentAttendeeId = null;
let currentJobId = null;


/* =========================================================
   STATE MANAGEMENT
========================================================= */

function hideAllStates() {
  readyState.classList.add("hidden");
  processingState.classList.add("hidden");
  successState.classList.add("hidden");
  errorState.classList.add("hidden");
}


function showReadyState() {
  hideAllStates();

  readyState.classList.remove("hidden");

  resetProcessingSteps();

  currentAttendeeId = null;
  currentJobId = null;

  attendeeInput.value = "";

  checkinButton.disabled = false;

  attendeeInput.focus();
}


function showProcessingState() {
  hideAllStates();

  processingState.classList.remove("hidden");
}


function showSuccessState(name) {
  hideAllStates();

  successState.classList.remove("hidden");

  successName.textContent = name || "Attendee";

  successMessage.textContent =
    "Your badge has been printed and your attendance is confirmed.";
}


function showErrorState(title, message) {
  hideAllStates();

  errorState.classList.remove("hidden");

  errorTitle.textContent = title;
  errorMessage.textContent = message;
}


/* =========================================================
   PROCESSING STEPS
========================================================= */

function resetProcessingSteps() {

  stepIdentity.classList.add("active");
  stepIdentity.classList.remove("complete");

  stepQueue.classList.remove("active");
  stepQueue.classList.remove("complete");

  stepPrinter.classList.remove("active");
  stepPrinter.classList.remove("complete");
}


function setStep(step, state) {

  step.classList.remove("active");
  step.classList.remove("complete");

  if (state === "active") {
    step.classList.add("active");
  }

  if (state === "complete") {
    step.classList.add("complete");
  }
}


/* =========================================================
   CHECK-IN
========================================================= */

async function checkIn() {

  const attendeeId =
    attendeeInput.value.trim().toUpperCase();


  /* -------------------------------------------------------
     VALIDATE ID
  ------------------------------------------------------- */

  if (!attendeeId) {

    showErrorState(
      "Enter your attendee ID.",
      "Please enter your attendee ID before continuing."
    );

    return;
  }


  /* -------------------------------------------------------
     STOP PREVIOUS POLLING
  ------------------------------------------------------- */

  stopPolling();


  currentAttendeeId = attendeeId;
  currentJobId = null;

  checkinButton.disabled = true;


  /* -------------------------------------------------------
     SHOW PROCESSING SCREEN IMMEDIATELY
  ------------------------------------------------------- */

  showProcessingState();

  processingMessage.textContent =
    "Verifying your attendee information...";

  processingIcon.textContent = "◌";

  resetProcessingSteps();

  setStep(stepIdentity, "active");


  try {

    /* =====================================================
       STEP 1 — VERIFY ATTENDEE
    ===================================================== */

    const response = await fetch("/api/checkin", {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        attendeeId: attendeeId
      })
    });


    const data = await response.json();


    /* =====================================================
       DUPLICATE SCAN
    ===================================================== */

    if (response.status === 409) {

      stopPolling();

      if (data.status === "CHECKED_IN") {

        showErrorState(
          "Already checked in.",
          `${data.name} has already completed check-in and must not receive another badge.`
        );

      } else {

        showErrorState(
          "Badge already processing.",
          "This attendee already has a badge print request in progress."
        );

      }

      checkinButton.disabled = false;

      return;
    }


    /* =====================================================
       ATTENDEE NOT FOUND
    ===================================================== */

    if (response.status === 404) {

      stopPolling();

      showErrorState(
        "Attendee not found.",
        "We couldn't find that attendee ID. Please check the ID and try again."
      );

      checkinButton.disabled = false;

      return;
    }


    /* =====================================================
       OTHER BACKEND ERROR
    ===================================================== */

    if (!response.ok) {

      throw new Error(
        data.error ||
        "Unable to process your check-in."
      );

    }


    /* =====================================================
       STEP 1 COMPLETE
    ===================================================== */

    setStep(stepIdentity, "complete");

    setStep(stepQueue, "active");

    processingMessage.textContent =
      "Your badge request has been added to the print queue.";


    /* =====================================================
       SAVE JOB ID
    ===================================================== */

    currentJobId = data.jobId;


    /* =====================================================
       STEP 2 — QUEUE
    ===================================================== */

    await wait(350);

    setStep(stepQueue, "complete");

    setStep(stepPrinter, "active");

    processingMessage.textContent =
      "Your badge is being printed. Please wait...";


    /* =====================================================
       STEP 3 — TRIGGER ASYNC PRINTER
    ===================================================== */

    triggerPrinter();


    /* =====================================================
       WAIT FOR WEBHOOK CONFIRMATION
    ===================================================== */

    startPolling();


  } catch (error) {

    console.error(
      "Check-in failed:",
      error
    );


    stopPolling();

    showErrorState(
      "Check-in unavailable.",
      error.message ||
      "Something went wrong while processing your check-in."
    );

    checkinButton.disabled = false;
  }
}


/* =========================================================
   TRIGGER PRINTER
========================================================= */

async function triggerPrinter() {

  try {

    const response = await fetch(
      "/api/printer",
      {
        method: "POST"
      }
    );


    const data = await response.json();


    console.log(
      "Printer response:",
      data
    );


    if (!response.ok) {

      console.error(
        "Printer error:",
        data.error ||
        "Printer request failed."
      );

    }

  } catch (error) {

    console.error(
      "Printer request failed:",
      error
    );

  }
}


/* =========================================================
   POLLING FOR WEBHOOK CONFIRMATION
========================================================= */

function startPolling() {

  stopPolling();

  pollAttendeeStatus();

  pollingTimer = setInterval(
    pollAttendeeStatus,
    700
  );
}


async function pollAttendeeStatus() {

  if (!currentAttendeeId) {
    return;
  }


  try {

    const response = await fetch(
      "/api/attendees",
      {
        cache: "no-store"
      }
    );


    if (!response.ok) {
      return;
    }


    const data = await response.json();


    const attendee =
      data.attendees.find(
        person =>
          person.id === currentAttendeeId
      );


    /* =====================================================
       ATTENDEE DISAPPEARED
    ===================================================== */

    if (!attendee) {

      stopPolling();

      showErrorState(
        "Attendee not found.",
        "The attendee could not be found while checking the status."
      );

      checkinButton.disabled = false;

      return;
    }


    /* =====================================================
       STILL PENDING
    ===================================================== */

    if (attendee.status === "PENDING") {

      processingMessage.textContent =
        "Your badge is being printed. Please wait...";

      processingIcon.textContent = "◌";

      return;
    }


    /* =====================================================
       CHECKED IN
    ===================================================== */

    if (attendee.status === "CHECKED_IN") {

      stopPolling();


      setStep(
        stepPrinter,
        "complete"
      );


      processingMessage.textContent =
        "Badge printing confirmed.";


      await wait(500);


      showSuccessState(
        attendee.name
      );


      return;
    }


    /* =====================================================
       AVAILABLE / UNEXPECTED FAILURE
    ===================================================== */

    if (attendee.status === "AVAILABLE") {

      stopPolling();

      showErrorState(
        "Check-in was not completed.",
        "The badge printer did not confirm the request. Please try again."
      );

      checkinButton.disabled = false;

      return;
    }


  } catch (error) {

    /*
      Temporary polling failures are ignored.
      The next polling cycle will try again.
    */

    console.warn(
      "Temporary status check failed:",
      error
    );
  }
}


/* =========================================================
   STOP POLLING
========================================================= */

function stopPolling() {

  if (pollingTimer !== null) {

    clearInterval(
      pollingTimer
    );

    pollingTimer = null;
  }
}


/* =========================================================
   RESET / RETURN
========================================================= */

function resetKiosk() {

  stopPolling();

  currentAttendeeId = null;
  currentJobId = null;

  attendeeInput.value = "";

  showReadyState();
}


/* =========================================================
   DEMO IDS
========================================================= */

document
  .querySelectorAll("[data-demo-id]")
  .forEach(button => {

    button.addEventListener(
      "click",
      () => {

        attendeeInput.value =
          button.dataset.demoId;

        attendeeInput.focus();

      }
    );

  });


/* =========================================================
   CHECK-IN BUTTON
========================================================= */

checkinButton.addEventListener(
  "click",
  checkIn
);


/* =========================================================
   ENTER KEY
========================================================= */

attendeeInput.addEventListener(
  "keydown",
  event => {

    if (event.key === "Enter") {

      event.preventDefault();

      checkIn();

    }

  }
);


/* =========================================================
   RETURN BUTTON
========================================================= */

returnBtn.addEventListener(
  "click",
  resetKiosk
);


errorReturnBtn.addEventListener(
  "click",
  resetKiosk
);


/* =========================================================
   ESCAPE
========================================================= */

document.addEventListener(
  "keydown",
  event => {

    if (event.key === "Escape") {

      resetKiosk();

    }

  }
);


/* =========================================================
   SMALL DELAY HELPER
========================================================= */

function wait(milliseconds) {

  return new Promise(
    resolve =>
      setTimeout(
        resolve,
        milliseconds
      )
  );
}


/* =========================================================
   INITIAL STATE
========================================================= */

window.addEventListener(
  "load",
  () => {

    showReadyState();

  }
);