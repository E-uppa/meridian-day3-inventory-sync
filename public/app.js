const attendeeInput = document.getElementById("attendeeId");
const checkinButton = document.getElementById("checkinBtn");

const readyState = document.getElementById("readyState");
const processingState = document.getElementById("processingState");
const successState = document.getElementById("successState");
const errorState = document.getElementById("errorState");

const processingMessage =
  document.getElementById("processingMessage");

const processingIcon =
  document.getElementById("processingIcon");

const stepIdentity =
  document.getElementById("stepIdentity");

const stepQueue =
  document.getElementById("stepQueue");

const stepPrinter =
  document.getElementById("stepPrinter");

const successName =
  document.getElementById("successName");

const successMessage =
  document.getElementById("successMessage");

const errorTitle =
  document.getElementById("errorTitle");

const errorMessage =
  document.getElementById("errorMessage");

const returnButton =
  document.getElementById("returnBtn");

const errorReturnButton =
  document.getElementById("errorReturnBtn");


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


function showReady() {

  hideAllStates();

  readyState.classList.remove("hidden");

  currentAttendeeId = null;
  currentJobId = null;

  attendeeInput.value = "";

  checkinButton.disabled = false;

  setTimeout(() => {
    attendeeInput.focus();
  }, 100);
}


function showProcessing() {

  hideAllStates();

  processingState.classList.remove("hidden");
}


function showSuccess(name) {

  hideAllStates();

  successState.classList.remove("hidden");

  successName.textContent = name || "Attendee";

}


function showError(title, message) {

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
  stepQueue.classList.remove("active");
  stepPrinter.classList.remove("active");

  processingIcon.textContent = "◌";

  processingMessage.textContent =
    "Verifying your attendee information...";
}


function setQueueState() {

  stepIdentity.classList.add("active");
  stepQueue.classList.add("active");

  processingMessage.textContent =
    "Your badge request has been accepted and queued.";

  processingIcon.textContent = "◌";
}


function setPrinterState() {

  stepIdentity.classList.add("active");
  stepQueue.classList.add("active");
  stepPrinter.classList.add("active");

  processingMessage.textContent =
    "Your badge is being printed. Please wait for confirmation.";

  processingIcon.textContent = "◌";
}


/* =========================================================
   CHECK-IN
========================================================= */

async function checkIn() {

  const attendeeId =
    attendeeInput.value.trim().toUpperCase();


  if (!attendeeId) {

    showError(
      "We need your attendee ID.",
      "Enter your attendee ID before continuing."
    );

    return;
  }


  stopPolling();

  currentAttendeeId = attendeeId;
  currentJobId = null;

  checkinButton.disabled = true;

  resetProcessingSteps();

  showProcessing();


  try {

    const response = await fetch(
      "/api/checkin",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          attendeeId
        })
      }
    );


    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }


    /* =====================================================
       NOT FOUND
    ===================================================== */

    if (response.status === 404) {

      showError(
        "We couldn't find you.",
        "That attendee ID doesn't exist. Please check the ID and try again."
      );

      checkinButton.disabled = false;

      return;
    }


    /* =====================================================
       DUPLICATE
    ===================================================== */

    if (response.status === 409) {

      if (data.status === "CHECKED_IN") {

        showError(
          "You're already checked in.",
          `${data.name || "This attendee"} already has a confirmed badge. No second badge will be printed.`
        );

        checkinButton.disabled = false;

        return;
      }


      /*
        Already pending.

        We don't create another job.
        We simply resume watching the existing job.
      */

      currentJobId = data.jobId || null;

      setQueueState();

      showProcessing();

      startPolling();

      return;
    }


    /* =====================================================
       OTHER ERROR
    ===================================================== */

    if (!response.ok) {

      throw new Error(
        data.error ||
        data.details ||
        "Unable to start check-in."
      );
    }


    /* =====================================================
       REQUEST ACCEPTED
    ===================================================== */

    currentJobId = data.jobId || null;

    setQueueState();

    showProcessing();


    /*
      The backend has accepted the request.

      We now wait for the asynchronous process.

      For the local prototype, /api/print is the existing
      printer simulation you already built. Calling it here
      starts that simulation; it then calls /api/webhook.

      The frontend NEVER changes the attendee to CHECKED_IN.
      Only the webhook does that.
    */

    triggerPrinterSimulation();


    startPolling();

  } catch (error) {

    console.error("Check-in error:", error);

    showError(
      "Something went wrong.",
      error.message || "We couldn't process your check-in. Please try again."
    );

    checkinButton.disabled = false;
  }
}


/* =========================================================
   LOCAL PRINTER SIMULATION
========================================================= */

async function triggerPrinterSimulation() {

  /*
    This uses the printer-processing endpoint you already
    created.

    It does NOT modify the backend logic.

    The endpoint takes the queued job, marks it PROCESSING,
    then calls your webhook with COMPLETED.

    The webhook is still responsible for changing the
    attendee from PENDING to CHECKED_IN.
  */

  try {

    await new Promise(resolve => {
      setTimeout(resolve, 700);
    });


    setPrinterState();


    const response = await fetch(
      "/api/print",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      }
    );


    if (!response.ok) {

      console.warn(
        "Printer simulation did not complete:",
        response.status
      );
    }

  } catch (error) {

    /*
      Do not immediately show an error.

      The attendee status is still monitored through
      /api/attendees.
    */

    console.warn(
      "Printer simulation warning:",
      error.message
    );
  }
}


/* =========================================================
   POLLING
========================================================= */

function startPolling() {

  stopPolling();

  /*
    Check immediately.
  */

  pollAttendeeStatus();


  /*
    Then continue checking every 1.5 seconds.
  */

  pollingTimer = setInterval(
    pollAttendeeStatus,
    1500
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
        method: "GET",
        cache: "no-store"
      }
    );


    if (!response.ok) {
      return;
    }


    const data = await response.json();


    if (
      !data ||
      !Array.isArray(data.attendees)
    ) {
      return;
    }


    const attendee =
      data.attendees.find(
        person =>
          person.id === currentAttendeeId
      );


    /* =====================================================
       NOT FOUND
    ===================================================== */

    if (!attendee) {

      stopPolling();

      showError(
        "Attendee not found.",
        "We couldn't locate that attendee record."
      );

      checkinButton.disabled = false;

      return;
    }


    /* =====================================================
       PENDING
    ===================================================== */

    if (attendee.status === "PENDING") {

      setPrinterState();

      return;
    }


    /* =====================================================
       CHECKED IN
    ===================================================== */

    if (attendee.status === "CHECKED_IN") {

      stopPolling();

      currentJobId =
        attendee.jobId || currentJobId;


      /*
        THIS is the success moment.

        The webhook has already confirmed the
        print job.
      */

      showSuccess(attendee.name);

      return;
    }


    /* =====================================================
       UNKNOWN STATE
    ===================================================== */

    processingMessage.textContent =
      "Your check-in is still being processed...";

  } catch (error) {

    /*
      Temporary polling failure should not cause
      the kiosk to falsely display an error.

      Continue polling.
    */

    console.warn(
      "Status polling warning:",
      error.message
    );
  }
}


/* =========================================================
   STOP POLLING
========================================================= */

function stopPolling() {

  if (pollingTimer !== null) {

    clearInterval(pollingTimer);

    pollingTimer = null;
  }
}


/* =========================================================
   RETURN TO CHECK-IN
========================================================= */

function returnToCheckIn() {

  stopPolling();

  showReady();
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
   BUTTON
========================================================= */

checkinButton.addEventListener(
  "click",
  checkIn
);


/* =========================================================
   ENTER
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
   RETURN BUTTONS
========================================================= */

returnButton.addEventListener(
  "click",
  returnToCheckIn
);


errorReturnButton.addEventListener(
  "click",
  returnToCheckIn
);


/* =========================================================
   ESCAPE
========================================================= */

document.addEventListener(
  "keydown",
  event => {

    if (
      event.key === "Escape" &&
      !readyState.classList.contains("hidden")
    ) {
      return;
    }

    if (event.key === "Escape") {
      returnToCheckIn();
    }

  }
);


/* =========================================================
   INITIAL LOAD
========================================================= */

window.addEventListener(
  "load",
  () => {

    showReady();

  }
);