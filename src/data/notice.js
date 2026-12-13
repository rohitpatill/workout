// The notice every user must accept before using the app. If the wording changes in a way
// people should re-read, raise NOTICE_VERSION in auth.js and everyone is asked again.
export const NOTICE = {
  title: 'Before you start',
  intro: 'Please read this carefully. It explains what this app is and what it is not.',
  points: [
    ['Made with AI, not by a professional', 'The workout plans, weights, diet suggestions and 3D demonstrations in this app were created with the help of artificial intelligence. They were not written or reviewed by a certified fitness trainer, physiotherapist, dietitian or doctor.'],
    ['Not medical advice', 'Nothing here is medical, physiotherapy or nutrition advice, and it does not replace an assessment by a qualified professional who knows you.'],
    ['Check with a professional first', 'Talk to a doctor before you start if you have any injury, pain, heart or blood-pressure condition, diabetes, are pregnant, recently had surgery, or have not exercised for a long time. For a plan made for your body, work with a certified trainer or physiotherapist.'],
    ['The 3D figure is a guide only', 'The animations show the general movement and equipment setup. They can be inaccurate in detail. Learn correct form from a qualified trainer.'],
    ['Stop if something is wrong', 'Stop exercising and get medical help if you feel sharp pain, chest pain, dizziness, shortness of breath, or numbness or tingling.'],
    ['You use it at your own risk', 'Exercise and diet changes carry a risk of injury. By continuing you accept that you are responsible for how you use this app, and that its creators are not liable for any injury, loss or health problem that results.'],
  ],
  confirm: 'I have read and understood this, and I choose to continue at my own risk.',
};
