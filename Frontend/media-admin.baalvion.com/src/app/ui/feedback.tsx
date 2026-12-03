'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';

interface Question {
  title: string;
  /** Present when an answer has to be typed. */
  input?: { label: string; required?: boolean };
  confirm: string;
  resolve: (answer: string | null) => void;
}

let showQuestion: ((question: Question) => void) | null = null;
let showToast: ((message: string) => void) | null = null;

export const toast = (message: string) => showToast?.(message);

function open(question: Omit<Question, 'resolve'>) {
  return new Promise<string | null>((resolve) => {
    if (showQuestion) showQuestion({ ...question, resolve });
    else resolve(null);
  });
}

export const confirmAction = async (title: string, confirm = 'Confirm') => (await open({ title, confirm })) !== null;

/** Returns null when cancelled. */
export const askText = (title: string, inputLabel: string, options: { required?: boolean; confirm?: string } = {}) =>
  open({ title, input: { label: inputLabel, required: options.required }, confirm: options.confirm ?? 'Save' });

export function FeedbackHost() {
  const [question, setQuestion] = useState<Question | null>(null);
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    showQuestion = setQuestion;
    showToast = (message) => {
      const id = ++nextId.current;
      setToasts((current) => [...current, { id, message }]);
      setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4000);
    };
    return () => {
      showQuestion = null;
      showToast = null;
    };
  }, []);

  useEffect(() => {
    if (question) dialog.current?.showModal();
  }, [question]);

  function answer(value: string | null) {
    question?.resolve(value);
    dialog.current?.close();
    setQuestion(null);
  }

  return (
    <>
      {question && (
        <dialog ref={dialog} onCancel={() => answer(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              answer(String(new FormData(event.currentTarget).get('answer') ?? '').trim());
            }}
          >
            <h2>{question.title}</h2>
            {question.input && (
              <label>
                {question.input.label}
                <textarea name="answer" rows={3} maxLength={500} required={question.input.required} autoFocus />
              </label>
            )}
            <div className="actions">
              <button type="button" onClick={() => answer(null)}>Cancel</button>
              <button className="primary">{question.confirm}</button>
            </div>
          </form>
        </dialog>
      )}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <Icon name="check" /> {t.message}
          </div>
        ))}
      </div>
    </>
  );
}
