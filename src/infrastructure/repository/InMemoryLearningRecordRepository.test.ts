import { describeLearningRecordRepositoryContract } from '../../testing/learningRecordRepositoryContract';
import { InMemoryLearningRecordRepository } from './InMemoryLearningRecordRepository';

describeLearningRecordRepositoryContract('InMemoryLearningRecordRepository', () => new InMemoryLearningRecordRepository());
