import { describeQuizSessionRepositoryContract } from '../../testing/quizSessionRepositoryContract';
import { InMemoryQuizSessionRepository } from './InMemoryQuizSessionRepository';

describeQuizSessionRepositoryContract('InMemoryQuizSessionRepository', () => new InMemoryQuizSessionRepository());
