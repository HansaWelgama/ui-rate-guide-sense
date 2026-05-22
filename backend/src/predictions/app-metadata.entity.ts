import {
  Entity, Column, PrimaryGeneratedColumn, CreateDateColumn
} from "typeorm";

@Entity("app_metadata")   //  new table name
export class AppMetadata {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  userId: string;

  @Column()
  appName: string;

  @Column({ nullable: true })
  category: string;

  @Column({ nullable: true })
  type: string;

  @Column({ nullable: true })
  price: string;

  @Column({ nullable: true })
  contentRating: string;

  @Column({ type: "text", nullable: true })
  shortDesc: string;

  @Column({ nullable: true })
  sizeMb: string;

  @Column({ nullable: true })
  installs: string;

  @Column({ type: "text", nullable: true })
  s3Keys: string;           // JSON stringified s3 keys

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: "float", nullable: true })
rating: number;

@Column({ nullable: true })
label: string;           // Good / Medium / Bad

@Column({ type: "float", nullable: true })
confidence: number;

@Column({ type: "int", nullable: true })
screenshotCount: number;

@Column({ type: "json", nullable: true })
mlResult: object;        // full ML response stored as JSON

@Column({ type: "simple-array", nullable: true })
fileNames: string[];

}
