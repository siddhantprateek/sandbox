import json
import os
from typing import AsyncGenerator
from anthropic import AsyncAnthropic
from dotenv import load_dotenv

from claudesdk.tools import TOOLS, TOOL_HANDLERS, SYSTEM_PROMPT

load_dotenv()

# Initialize Anthropic Async Client centrally here so it can be reused
client = AsyncAnthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))
MODEL = os.environ.get("MODEL", "claude-3-5-sonnet-20241022")

async def agent_stream(query: str) -> AsyncGenerator[str, None]:
    """
    The Core Agent Loop (from s01/s02), adapted for Async streaming.
    Yields JSON chunks natively for EventSourceResponse (SSE).
    """
    messages = [{"role": "user", "content": query}]

    while True:
        # We use stream() to emit the assistant's response live
        yield json.dumps({"event": "turn_start"})
        
        # 1. Stream the LLM response
        async with client.messages.stream(
            model=MODEL,
            system=SYSTEM_PROMPT,
            messages=messages,
            tools=TOOLS,
            max_tokens=8192,
        ) as stream:
            async for event in stream:
                if event.type == "text":
                    yield json.dumps({"event": "text_delta", "text": event.text})
                
                elif event.type == "tool_use":
                    yield json.dumps({
                        "event": "tool_call",
                        "id": event.id,
                        "name": event.name,
                        "input": getattr(event, "input", {})
                    })

        # Get final message to append to history
        response_msg = await stream.get_final_message()
        
        # Convert Anthropic SDK objects into plain dictionaries for the next API call
        assistant_content = []
        for block in response_msg.content:
            if block.type == "text":
                assistant_content.append({"type": "text", "text": block.text})
            elif block.type == "tool_use":
                assistant_content.append({
                    "type": "tool_use",
                    "id": block.id,
                    "name": block.name,
                    "input": block.input
                })
                
        messages.append({
            "role": "assistant",
            "content": assistant_content
        })

        # 2. Check stop reason. If not tool_use, we are done.
        if response_msg.stop_reason != "tool_use":
            yield json.dumps({"event": "done", "reason": response_msg.stop_reason})
            break

        # 3. We have tools to execute! Look through content blocks for tool_use.
        results = []
        for block in response_msg.content:
            if block.type == "tool_use":
                handler = TOOL_HANDLERS.get(block.name)
                
                yield json.dumps({
                    "event": "tool_executing",
                    "id": block.id,
                    "name": block.name
                })
                
                # Execute the tool
                if handler:
                    try:
                        output = await handler(**block.input)
                    except Exception as e:
                        output = f"Tool crashed: {e}"
                else:
                    output = f"Unknown tool: {block.name}"
                
                yield json.dumps({
                    "event": "tool_result",
                    "id": block.id,
                    "name": block.name,
                    "output": output
                })

                results.append({
                    "type": "tool_result",
                    "tool_use_id": block.id,
                    "content": output,
                })
                
        # 4. Append tool results to history as user role, then loop
        messages.append({"role": "user", "content": results})
