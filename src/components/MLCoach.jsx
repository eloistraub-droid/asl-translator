import { useState } from 'react';
import { isMotionLetter } from '../utils/abcCalibration.js';

function answerQuestion(question, letter) {
  const text = question.toLowerCase();
  const askedLetter = (question.match(/\b(?:letter|train|record|test|sign)\s+([a-z])\b/i)?.[1]
    || question.match(/^\s*([a-z])\s*\??$/i)?.[1])?.toUpperCase() || letter;
  if (/wrong|incorrect|guess|mix|accuracy|error/.test(text)) {
    return 'Which letter did you sign and what did the model show? In the trainer, select that letter and choose Test. If the trained result is wrong too, re-record three examples with slightly different angles and test again.';
  }
  if (/camera|hand|light|angle/.test(text)) {
    return 'Choose the hand you sign with, keep your whole hand inside the camera frame, and light it from the front. Move the other hand out of view.';
  }
  if (/save|storage|privacy|cloud/.test(text)) {
    return 'Save and return keeps completed letters in this browser and opens Admin Studio. Open Fingerspell on the same device and browser to use your training.';
  }
  if (/train|record|capture|test|example|letter|^\s*[a-z]\s*\??$/i.test(text)) {
    return isMotionLetter(askedLetter)
      ? `For ${askedLetter}, press Capture or Test, wait for Go, then trace the whole letter in about one second. In Fingerspell, choose Read J/Z motion and move as soon as your hand appears.`
      : `To train ${askedLetter}, choose it in the letter list, press Capture, and hold the shape steady. Capture three attempts with slightly different angles, then test with a fresh attempt.`;
  }
  return 'I can help with recording, testing, camera setup, and saving letters. For open-ended questions, use Ask ChatGPT.';
}

export default function MLCoach({ letter }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);

  function submit(event) {
    event.preventDefault();
    const text = question.trim();
    if (!text) return;
    setMessages((current) => [...current, { question: text, answer: answerQuestion(text, letter) }]);
    setQuestion('');
  }

  return <section className="panel ml-coach">
    <h2>ML training chat</h2>
    <p className="hint">Ask about recording, wrong guesses, testing, or saving. For general questions, <a href="https://chatgpt.com/" target="_blank" rel="noreferrer">Ask ChatGPT</a>.</p>
    <div className="ml-chat-log" role="log" aria-label="Training chat">
      {messages.map((entry, index) => <div key={index}><p><strong>You</strong> {entry.question}</p><p><strong>Training guide</strong> {entry.answer}</p></div>)}
    </div>
    <form className="form-stack" onSubmit={submit}>
      <label>Your question<input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} placeholder="Why did the model guess a different letter?" /></label>
      <button className="button secondary" disabled={!question.trim()}>Send</button>
    </form>
  </section>;
}
