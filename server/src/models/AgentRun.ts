import mongoose, { Schema, type Document } from 'mongoose';

export type AgentStatus =
  | 'Idle'
  | 'Analyzing'
  | 'Processing'
  | 'Collaborating'
  | 'Waiting for Approval'
  | 'Executing'
  | 'Completed'
  | 'Failed';

export interface IAgentStateRecord {
  agentId: string;
  name: string;
  role: string;
  status: AgentStatus;
  progress: number;
  startedAt?: Date;
  completedAt?: Date;
  inputSummary: string;
  outputSummary: string;
  structuredOutput: Record<string, unknown>;
  messagesSent: { to: string; summary: string; timestamp: Date }[];
  decisionMode: 'AI Recommendation' | 'Rule-Based Decision';
}

export interface IOptimizationComparison {
  before: {
    totalDeliveryMinutes: number;
    averageRiskScore: number;
    peopleServed: number;
    populationCoveragePct: number;
    supplyFulfillmentPct: number;
    vehiclesUtilized: number;
    wastageUnits: number;
    unmetDemandUnits: number;
  };
  after: {
    totalDeliveryMinutes: number;
    averageRiskScore: number;
    peopleServed: number;
    populationCoveragePct: number;
    supplyFulfillmentPct: number;
    vehiclesUtilized: number;
    wastageUnits: number;
    unmetDemandUnits: number;
  };
  improvements: {
    deliveryTimeSavedPct: number;
    riskReductionPct: number;
    coverageGainPct: number;
    fulfillmentGainPct: number;
    wastageReducedPct: number;
  };
  explanation: string;
}

export interface IAgentRun extends Document {
  runId: string;
  scenarioName: string;
  triggerType: 'manual_swarm' | 'simulation' | 'replan' | 'seed';
  status: 'running' | 'waiting_approval' | 'completed' | 'failed';
  agents: IAgentStateRecord[];
  events: {
    timestamp: Date;
    timeLabel: string;
    agentId: string;
    agentName: string;
    message: string;
    level: 'info' | 'warning' | 'critical' | 'success';
  }[];
  generatedMissionCodes: string[];
  optimizationComparison?: IOptimizationComparison;
  createdAt: Date;
  updatedAt: Date;
}

const AgentRunSchema = new Schema<IAgentRun>(
  {
    runId: { type: String, required: true, unique: true },
    scenarioName: { type: String, required: true },
    triggerType: {
      type: String,
      enum: ['manual_swarm', 'simulation', 'replan', 'seed'],
      default: 'manual_swarm',
    },
    status: {
      type: String,
      enum: ['running', 'waiting_approval', 'completed', 'failed'],
      default: 'running',
    },
    agents: [
      {
        agentId: String,
        name: String,
        role: String,
        status: String,
        progress: Number,
        startedAt: Date,
        completedAt: Date,
        inputSummary: String,
        outputSummary: String,
        structuredOutput: Schema.Types.Mixed,
        messagesSent: [
          {
            to: String,
            summary: String,
            timestamp: Date,
          },
        ],
        decisionMode: String,
      },
    ],
    events: [
      {
        timestamp: Date,
        timeLabel: String,
        agentId: String,
        agentName: String,
        message: String,
        level: { type: String, enum: ['info', 'warning', 'critical', 'success'], default: 'info' },
      },
    ],
    generatedMissionCodes: [{ type: String }],
    optimizationComparison: Schema.Types.Mixed,
  },
  { timestamps: true }
);

export const AgentRun = mongoose.model<IAgentRun>('AgentRun', AgentRunSchema);
