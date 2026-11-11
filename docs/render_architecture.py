#!/usr/bin/env python3
"""Render the Skill Studio architecture diagram (docs/architecture.png).

Requires the `diagrams` package and Graphviz (`dot` on PATH):
    pip install diagrams
    python3 docs/render_architecture.py

Node set is grounded in the deployed backend, not a new design:
  - amplify/backend.ts            auth + data + storage + three functions; Bedrock policy
  - amplify/auth/resource.ts      Cognito user pool, email login
  - amplify/data/resource.ts      AppSync code-first schema: Skill model (owner auth),
                                  generateSkill / validateAndPackage mutations, getBundleUrl query
  - amplify/storage/resource.ts   S3 bucket `skill-bundles`, per-identity prefixes
  - amplify/functions/generate    Bedrock Converse, Nova Pro primary, Claude Sonnet fallback
  - amplify/functions/process     assemble -> spec-validate -> adapt -> zip -> S3
  - amplify/functions/bundleUrl   owner check + 15-minute presigned GET

Icons: every node uses the official glyph for the service it represents. The browser
client uses the generic User glyph. The data store behind an Amplify Gen 2 `a.model` is
DynamoDB, so it is drawn with the DynamoDB glyph even though the schema never names it.
"""
import os

from diagrams import Cluster, Diagram, Edge
from diagrams.aws.compute import Lambda
from diagrams.aws.database import Dynamodb
from diagrams.aws.general import User
from diagrams.aws.ml import Bedrock
from diagrams.aws.mobile import Amplify, Appsync
from diagrams.aws.security import Cognito
from diagrams.aws.storage import S3

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "architecture")  # diagrams appends .png

GRAPH = {
    "fontsize": "24",
    "fontname": "Helvetica-Bold",
    "bgcolor": "white",
    "pad": "0.5",
    "nodesep": "1.2",
    "ranksep": "1.0",
    "splines": "spline",
    "newrank": "true",
}
NODE = {"fontsize": "12", "fontname": "Helvetica"}
EDGE = {"fontsize": "11", "fontname": "Helvetica", "fontcolor": "#333333"}

# Edge semantics (also stated in the README caption):
#   green  = request path the user drives (sign in, GraphQL calls)
#   blue   = backend data path (Lambda <-> Bedrock / DynamoDB / S3)
#   dashed = fallback or time-limited path
APP = dict(color="#1a7f37", fontcolor="#1a7f37", penwidth="1.6")
DATA = dict(color="#0b5fff", fontcolor="#0b5fff", penwidth="1.6")
FALLBACK = dict(style="dashed", color="#888888", fontcolor="#666666")

with Diagram(
    "Skill Studio",
    filename=OUT,
    outformat="png",
    show=False,
    direction="TB",
    graph_attr=GRAPH,
    node_attr=NODE,
    edge_attr=EDGE,
):
    user = User("Skill author\n(browser)")

    with Cluster("Amplify Hosting: React 19 + Vite SPA\nDescribe -> Draft -> Library -> Download"):
        spa = Amplify("Skill Studio SPA\nlive client-side pre-check")

    with Cluster("Amplify Gen 2 backend (code-first)", graph_attr={"rank": "same"}):
        appsync = Appsync("AppSync GraphQL API\nSkill model (owner auth)\n+ 3 custom operations")
        ddb = Dynamodb("Skill records\nstatus, issues, s3Key")
        cognito = Cognito("Cognito user pool\nemail sign-in")

    with Cluster("Lambda functions (one per custom operation)", graph_attr={"rank": "same"}):
        generate = Lambda("generateSkill\nBedrock Converse")
        process = Lambda("validateAndPackage\nassemble, validate, adapt, zip")
        bundle = Lambda("getBundleUrl\nowner check, presign")

    with Cluster("Model and storage", graph_attr={"rank": "same"}):
        nova = Bedrock("Amazon Nova Pro\n(primary)")
        sonnet = Bedrock("Claude Sonnet\n(fallback profile)")
        s3 = S3("skill-bundles bucket\nper-identity prefix")

    user >> Edge(label="sign in", **APP) >> cognito
    user >> Edge(**APP) >> spa
    spa >> Edge(label="GraphQL (Cognito JWT)", **APP) >> appsync
    appsync >> Edge(label="Skill CRUD, owner-scoped", **DATA) >> ddb

    appsync >> Edge(label="generateSkill", **APP) >> generate
    appsync >> Edge(label="validateAndPackage", **APP) >> process
    appsync >> Edge(label="getBundleUrl", **APP) >> bundle

    generate >> Edge(label="InvokeModel", **DATA) >> nova
    generate >> Edge(label="on any failure", **FALLBACK) >> sonnet
    process >> Edge(label="read / update record", **DATA) >> ddb
    process >> Edge(label="PutObject", **DATA) >> s3
    bundle >> Edge(label="15-min presigned URL", **FALLBACK) >> s3

print(OUT + ".png")
