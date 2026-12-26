import { describe, expect, it } from 'vitest';
import { fictionalAddedQuestionModel } from '../../testing/fictionalPack';
import { fictionalBook } from '../../testing/questionRepositoryContract';
import { certificationOfPackCode, certificationOfQuestion, isCertificationCode, subjectsOf } from './Certification';
import { importedSubjects } from './ImportedSubject';
import { Question } from './Question';
import { QuestionId } from './QuestionId';

describe('資格（PR 35）', () => {
  it('知っている資格だけを受け付け、科目は資格ごとに6つ', () => {
    expect(['g-kentei', 'sg', 'fe', '', null, 1].map(isCertificationCode)).toEqual([true, true, false, false, false, false]);
    expect(subjectsOf('g-kentei')).toEqual(['GK01', 'GK02', 'GK03', 'GK04', 'GK05', 'GK06']);
    expect(subjectsOf('sg')).toEqual(['SG01', 'SG02', 'SG03', 'SG04', 'SG05', 'SG06']);
  });

  it('記号と問題 ID だけで資格が分かる', () => {
    expect(['T1', 'T12', 'S1', 'S30'].map(certificationOfPackCode)).toEqual(['g-kentei', 'g-kentei', 'sg', 'sg']);
    expect(['GK02-0003', 'T1-0001', 'S1-0001'].map((id) => certificationOfQuestion(QuestionId.parse(id)))).toEqual(['g-kentei', 'g-kentei', 'sg']);
  });

  it('記号の資格と違う科目の問題は作れない', () => {
    const added = fictionalAddedQuestionModel('S1', 1, 'SG03');
    expect(added.subject).toBe('SG03');
    expect(() => fictionalAddedQuestionModel('S1', 1, 'GK01')).toThrow('科目');
    expect(() => fictionalAddedQuestionModel('T1', 1, 'SG01')).toThrow('科目');
    expect(added).toBeInstanceOf(Question);
  });
});

describe('importedSubjects（ホームのカード・出題条件の科目）', () => {
  const book = fictionalBook('GK02', [1, 2]);

  it('G検定は取り込んだ冊で決める（追加した問題だけの科目は入れない）', () => {
    const questions = [...book.questions, fictionalAddedQuestionModel('T1', 1, 'GK05')];
    expect(importedSubjects('g-kentei', [book.textbook], questions)).toEqual([{ subject: 'GK02', questionCount: 2, problemCount: 148 }]);
  });

  it('情報セキュリティマネジメント試験は追加した問題のある科目（科目の順）', () => {
    const questions = [fictionalAddedQuestionModel('S1', 1, 'SG06'), fictionalAddedQuestionModel('S1', 2, 'SG01'), fictionalAddedQuestionModel('S1', 3, 'SG06')];
    expect(importedSubjects('sg', [], questions)).toEqual([
      { subject: 'SG01', questionCount: 1, problemCount: 0 },
      { subject: 'SG06', questionCount: 2, problemCount: 0 },
    ]);
    expect(importedSubjects('sg', [], [])).toEqual([]);
  });
});
