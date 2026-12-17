import { describeMockExamRepositoryContract } from '../../testing/mockExamRepositoryContract';
import { InMemoryMockExamRepository } from './InMemoryMockExamRepository';

describeMockExamRepositoryContract('InMemoryMockExamRepository', () => new InMemoryMockExamRepository());
