"""One CPU-only probe for the externally delivered GitHub wake signal.
Requires separately approved secret on the selected Modal workspace.
No GPU, storage volume, recurring task or web endpoint.
"""
import modal
from office_modal_event import emit,supervise
app=modal.App("thuyen-office-event-probe")
image=modal.Image.debian_slim(python_version="3.11").add_local_python_source("office_modal_event")
@app.function(image=image,cpu=0.25,memory=256,timeout=60,max_containers=1,
              scaledown_window=2,retries=0,secrets=[modal.Secret.from_name("thuyen-office-event-github")])
def probe(job_id:str):
    return supervise(job_id,lambda:{"verified":True,"kind":"synthetic_cpu_probe"})
@app.local_entrypoint()
def main(job_id:str,confirmed:bool=False):
    if not confirmed:
        raise RuntimeError("Owner approval required")
    print(probe.remote(job_id))
