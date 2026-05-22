import { Test, TestingModule } from '@nestjs/testing';
import { PredictionsController } from './predictions.controller';
import { PredictionsService } from './predictions.service';

describe('PredictionsController', () => {
  let controller: PredictionsController;

  const mockService = {
    saveMetadata: jest.fn().mockResolvedValue({  //  updated method name
      id: 'test-uuid-123',
      appName: 'Test App',
    }),
    getMetadataById: jest.fn().mockResolvedValue({
      id: 'test-uuid-123',
      appName: 'Test App',
      s3Keys: '["screenshots/test.jpg"]',
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PredictionsController],
      providers: [
        {
          provide: PredictionsService,
          useValue: mockService,
        },
      ],
    }).compile();

    controller = module.get<PredictionsController>(PredictionsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should save metadata and return metadataId', async () => {
    const mockReq = { user: { userId: 'user-123' } };
    const mockBody = {
      appName: 'Test App',
      category: 'Education',
      type: 'Free',
      price: '0',
      contentRating: 'Everyone',
      shortDesc: 'A test app',
      sizeMb: '10',
      installs: '1000+',
      s3Keys: ['screenshots/test.jpg'],
    };

    const result = await controller.saveMetadata(mockReq, mockBody); 

    expect(result.success).toBe(true);
    expect(result.metadataId).toBe('test-uuid-123');                  
    expect(mockService.saveMetadata).toHaveBeenCalledWith('user-123', mockBody);
  });

  it('should return metadata by id', async () => {
    const result = await controller.getMetadata('test-uuid-123');

    expect(result).toBeDefined();
    expect(mockService.getMetadataById).toHaveBeenCalledWith('test-uuid-123');
  });
});
