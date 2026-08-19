import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { PlanProposalSchema, type PlanProposal, type TripDocument } from '@vacation/domain';

export interface Planner {
  propose(trip: TripDocument, message: string): Promise<PlanProposal>;
}

export class OpenAIPlanner implements Planner {
  private readonly client: OpenAI;
  constructor(apiKey: string, private readonly model = 'gpt-5.6-sol') {
    if (!apiKey) throw new Error('OPENAI_API_KEY is required');
    this.client = new OpenAI({apiKey});
  }

  async propose(trip: TripDocument, message: string): Promise<PlanProposal> {
    const response = await this.client.responses.parse({
      model: this.model,
      reasoning: {effort: 'low'},
      input: [
        {role: 'system', content: 'You are a careful trip-planning editor. Propose only operations allowed by the schema. Preserve existing IDs when updating. Use UUIDv4 for new records. Do not invent bookings, prices, opening times, or sources; state uncertainty as an assumption. Keep the trip feasible and return no arbitrary HTML.'},
        {role: 'user', content: `Current trip document:\n${JSON.stringify(trip)}\n\nCustomer request:\n${message}`}
      ],
      text: {format: zodTextFormat(PlanProposalSchema, 'trip_plan_proposal')}
    });
    if (!response.output_parsed) throw new Error('Planner returned no structured proposal');
    return PlanProposalSchema.parse(response.output_parsed);
  }
}

export class DemoPlanner implements Planner {
  async propose(_trip: TripDocument, message: string): Promise<PlanProposal> {
    return {
      message: `Demo planner received: “${message.slice(0, 180)}”. Configure OPENAI_API_KEY and PLANNER_PROVIDER=openai to generate validated changes.`,
      assumptions: ['No provider call was made in demo mode.'],
      operations: []
    };
  }
}
