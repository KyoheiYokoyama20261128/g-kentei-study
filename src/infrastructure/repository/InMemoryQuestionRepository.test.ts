import { describeQuestionRepositoryContract } from '../../testing/questionRepositoryContract';
import { InMemoryQuestionRepository } from './InMemoryQuestionRepository';

describeQuestionRepositoryContract('InMemoryQuestionRepository', () => new InMemoryQuestionRepository());
