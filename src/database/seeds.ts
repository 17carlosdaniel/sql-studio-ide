export const seeds: Record<string, string> = {
  "Loja virtual": `CREATE TABLE clientes(id int primary key, nome text not null, cidade text);
CREATE TABLE pedidos(id int primary key, cliente_id int references clientes, total numeric(10,2) check(total>=0), status text);
INSERT INTO clientes VALUES (1,'Aurora','Recife'),(2,'Ipê','Curitiba'),(3,'Maré','Natal'),(4,'Luar','Belém');
INSERT INTO pedidos VALUES (1001,1,189.90,'Entregue'),(1002,3,79.00,'Em preparo'),(1003,2,249.50,'Entregue'),(1004,1,52.90,'Enviado'),(1005,4,114.00,'Enviado');`,
  Biblioteca: `CREATE TABLE autores(id int primary key,nome text); CREATE TABLE livros(id int primary key,titulo text,autor_id int references autores); INSERT INTO autores VALUES (1,'L. Serra'); INSERT INTO livros VALUES(1,'Travessia',1);`,
  Escola: `CREATE TABLE turmas(id int primary key,nome text); CREATE TABLE alunos(id int primary key,nome text,turma_id int references turmas); INSERT INTO turmas VALUES (1,'Turma A'); INSERT INTO alunos VALUES (1,'Sol',1),(2,'Lua',1);`,
  Empresa: `CREATE TABLE departamentos(id int primary key,nome text); CREATE TABLE funcionarios(id int primary key,nome text,departamento_id int references departamentos);INSERT INTO departamentos VALUES(1,'Design'); INSERT INTO funcionarios VALUES(1,'Alex',1);`,
  Hospital: `CREATE TABLE especialidades(id int primary key,nome text); CREATE TABLE medicos(id int primary key,nome text,especialidade_id int references especialidades); INSERT INTO especialidades VALUES(1,'Clínica'); INSERT INTO medicos VALUES(1,'Exemplo A',1);`,
  Vazio: "",
};
export const demo = `-- Pedidos e seus clientes
SELECT
    p.id, c.nome AS cliente,
    p.total, p.status
FROM pedidos AS p
JOIN clientes AS c ON c.id = p.cliente_id
ORDER BY p.id;`;
seeds["Loja virtual"] += `
CREATE TABLE categorias(id integer PRIMARY KEY, nome text UNIQUE NOT NULL);
CREATE TABLE fornecedores(id integer PRIMARY KEY, nome text NOT NULL);
CREATE TABLE produtos(id integer PRIMARY KEY,nome text NOT NULL,preco numeric(10,2) CHECK(preco>0),categoria_id int REFERENCES categorias,fornecedor_id int REFERENCES fornecedores);
CREATE TABLE estoque(produto_id int PRIMARY KEY REFERENCES produtos,quantidade int CHECK(quantidade>=0));
CREATE TABLE itens_pedido(pedido_id int REFERENCES pedidos,produto_id int REFERENCES produtos,quantidade int CHECK(quantidade>0),PRIMARY KEY(pedido_id,produto_id));
CREATE TABLE pagamentos(id integer PRIMARY KEY,pedido_id int REFERENCES pedidos,valor numeric(10,2) CHECK(valor>0),metodo text);
INSERT INTO categorias VALUES (1,'Casa'),(2,'Papelaria'); INSERT INTO fornecedores VALUES (1,'Serra'),(2,'Norte');
INSERT INTO produtos VALUES (1,'Luminária',189.90,1,1),(2,'Caderno',79,2,2),(3,'Vaso',249.50,1,2),(4,'Agenda',52.90,2,1),(5,'Caneta',19,2,1);
INSERT INTO estoque VALUES(1,3),(2,10),(3,0),(4,6),(5,87);
INSERT INTO itens_pedido VALUES(1001,1,1),(1002,2,1),(1003,3,1),(1004,4,1),(1005,5,6);
INSERT INTO pagamentos SELECT id,id,total,CASE WHEN id%2=0 THEN 'Pix' ELSE 'Cartão' END FROM pedidos;`;
seeds.Escola += `CREATE TABLE professores(id int PRIMARY KEY,nome text); CREATE TABLE disciplinas(id int PRIMARY KEY,nome text,professor_id int REFERENCES professores);
CREATE TABLE matriculas(id int PRIMARY KEY, aluno_id int REFERENCES alunos, disciplina_id int REFERENCES disciplinas, UNIQUE(aluno_id,disciplina_id));
CREATE TABLE notas(id int PRIMARY KEY, matricula_id int REFERENCES matriculas,nota numeric CHECK(nota BETWEEN 0 AND 10));
CREATE TABLE frequencias(matricula_id int REFERENCES matriculas,dia date,presente boolean,PRIMARY KEY(matricula_id,dia));
INSERT INTO professores VALUES(1,'Cris'),(2,'Bia'); INSERT INTO disciplinas VALUES(1,'Lógica',1),(2,'História',2); INSERT INTO matriculas VALUES(1,1,1),(2,1,2),(3,2,2); INSERT INTO notas VALUES(1,1,8.5),(2,2,7),(3,3,9); INSERT INTO frequencias VALUES(1,'2025-03-10',true),(2,'2025-03-10',false);`;
seeds.Empresa += `CREATE TABLE cargos(id int PRIMARY KEY,titulo text UNIQUE);ALTER TABLE funcionarios ADD COLUMN cargo_id int REFERENCES cargos;
CREATE TABLE projetos(id int PRIMARY KEY,nome text,departamento_id int REFERENCES departamentos);CREATE TABLE salarios(funcionario_id int REFERENCES funcionarios,inicio date,valor numeric CHECK(valor>0),PRIMARY KEY(funcionario_id,inicio));
INSERT INTO departamentos VALUES(2,'Engenharia');INSERT INTO cargos VALUES(1,'Designer'),(2,'Analista');UPDATE funcionarios SET cargo_id=1;INSERT INTO funcionarios VALUES(2,'Isa',2,2);INSERT INTO projetos VALUES(1,'Portal',1),(2,'Catálogo',2); INSERT INTO salarios VALUES(1,'2025-01-01',4500),(2,'2025-02-01',6100);`;
seeds.Biblioteca += `CREATE TABLE categorias(id int PRIMARY KEY,nome text);ALTER TABLE livros ADD COLUMN categoria_id int REFERENCES categorias;CREATE TABLE usuarios(id int PRIMARY KEY,nome text);
CREATE TABLE emprestimos(id int PRIMARY KEY,livro_id int REFERENCES livros,usuario_id int REFERENCES usuarios,inicio date);CREATE TABLE devolucoes(emprestimo_id int PRIMARY KEY REFERENCES emprestimos,fim date);
INSERT INTO categorias VALUES(1,'Ficção'),(2,'Poesia');UPDATE livros SET categoria_id=1;INSERT INTO autores VALUES(2,'C. Vale');INSERT INTO livros VALUES(2,'Rio',2,2);INSERT INTO usuarios VALUES(1,'Lia'),(2,'Noa');INSERT INTO emprestimos VALUES(1,1,1,'2025-03-01'),(2,2,2,'2025-03-10');INSERT INTO devolucoes VALUES(1,'2025-03-12');`;
seeds.Hospital += `CREATE TABLE pacientes(id int PRIMARY KEY,nome text);CREATE TABLE consultas(id int PRIMARY KEY, paciente_id int REFERENCES pacientes,medico_id int REFERENCES medicos,agenda timestamp);CREATE TABLE exames(id int PRIMARY KEY,consulta_id int REFERENCES consultas,nome text);
INSERT INTO especialidades VALUES(2,'Cardiologia');INSERT INTO medicos VALUES(2,'Exemplo B',2);INSERT INTO pacientes VALUES(1,'Paciente A'),(2,'Paciente B');INSERT INTO consultas VALUES(1,1,1,'2025-05-10 10:00'),(2,2,2,'2025-05-11 14:00');INSERT INTO exames VALUES(1,1,'Hemograma'),(2,2,'Eletrocardiograma');`;

seeds.Escola += `
INSERT INTO turmas VALUES (2,'Turma B'),(3,'Turma C');
INSERT INTO professores VALUES (3,'Davi'),(4,'Elis');
INSERT INTO disciplinas VALUES (3,'Matemática',3),(4,'Química',4),(5,'Artes',NULL);
INSERT INTO alunos SELECT n+2,(ARRAY['Ana','Beto','Caio','Dora','Enzo','Flora','Gil','Hugo','Iara','João','Kátia','Leo','Mel','Nina','Otto','Pia','Rui','Tess'])[n],1+n%3 FROM generate_series(1,18) g(n);
INSERT INTO matriculas SELECT 3+row_number() OVER (ORDER BY a.id,d.id),a.id,d.id FROM alunos a JOIN disciplinas d ON d.id<=4 AND (a.id+d.id)%3<>0 WHERE a.id>2;
INSERT INTO notas SELECT m.id,m.id,CASE WHEN m.id%9=0 THEN NULL ELSE 4+(m.id*37%61)/10.0 END FROM matriculas m WHERE m.id>3;
INSERT INTO frequencias SELECT m.id,DATE '2025-03-11'+n,(m.id*7+n*3)%5<>0 FROM matriculas m CROSS JOIN generate_series(0,4) g(n);`;
seeds.Empresa += `
INSERT INTO departamentos VALUES (3,'Finanças'),(4,'Atendimento'),(5,'Pesquisa');
INSERT INTO cargos VALUES (3,'Coordenação'),(4,'Estágio');
INSERT INTO funcionarios SELECT n+2,(ARRAY['Bento','Clara','Dalva','Eva','Fábio','Gael','Helena','Ivo','Júlia','Kauã','Lara','Murilo','Nair','Olga','Paulo','Rita','Saulo','Téo'])[n],CASE WHEN n%9=0 THEN NULL ELSE 1+n%4 END,1+n%4 FROM generate_series(1,18) g(n);
INSERT INTO projetos VALUES (3,'Orçamento',3),(4,'Central de ajuda',4),(5,'Aplicativo',2),(6,'Marca',1);
INSERT INTO salarios SELECT f.id,DATE '2025-01-01'+a*365,(2200+f.id*310+f.cargo_id*450)*(1+a*0.08) FROM funcionarios f CROSS JOIN generate_series(0,1) g(a) WHERE f.id>2;`;
seeds.Biblioteca += `
INSERT INTO categorias VALUES (3,'História'),(4,'Ciência');
INSERT INTO autores VALUES (3,'M. Prado'),(4,'R. Lago'),(5,'T. Campos');
INSERT INTO livros SELECT n+2,(ARRAY['Maré alta','O farol','Pedra e sal','Jardim norte','Atlas breve','Noite clara','Sete pontes','Cartas do sul','A ilha','Vento leste','Raízes','Linha do tempo','Orvalho','O arquivo','Constelações','Terra fria'])[n],1+n%5,1+n%4 FROM generate_series(1,16) g(n);
INSERT INTO usuarios VALUES (3,'Rafa'),(4,'Duda'),(5,'Zeca'),(6,'Mila'),(7,'Yara');
INSERT INTO emprestimos SELECT n+2,1+n*5%18,1+n%6,DATE '2025-03-12'+n*3 FROM generate_series(1,28) g(n);
INSERT INTO devolucoes SELECT id,inicio+5+id%14 FROM emprestimos WHERE id>2 AND id%4<>0;`;
seeds.Hospital += `
INSERT INTO especialidades VALUES (3,'Pediatria'),(4,'Ortopedia');
INSERT INTO medicos VALUES (3,'Exemplo C',3),(4,'Exemplo D',4),(5,'Exemplo E',1);
INSERT INTO pacientes SELECT n,'Paciente '||chr(64+n) FROM generate_series(3,15) g(n);
INSERT INTO consultas SELECT n+2,1+n*4%15,1+n%5,TIMESTAMP '2025-05-12 08:00'+n*INTERVAL '5 hours' FROM generate_series(1,30) g(n);
INSERT INTO exames SELECT row_number() OVER (ORDER BY id)+2,id,(ARRAY['Hemograma','Raio X','Ultrassom','Glicemia'])[1+id%4] FROM consultas WHERE id>2 AND id%3<>0;`;
seeds["Vendas em escala"] = `
CREATE TABLE clientes(id integer PRIMARY KEY,nome text NOT NULL,cidade text);
CREATE TABLE categorias(id integer PRIMARY KEY,nome text NOT NULL);
CREATE TABLE fornecedores(id integer PRIMARY KEY,nome text NOT NULL);
CREATE TABLE produtos(id integer PRIMARY KEY,nome text NOT NULL,preco numeric(10,2) CHECK(preco>0),categoria_id int REFERENCES categorias,fornecedor_id int REFERENCES fornecedores);
CREATE TABLE pedidos(id integer PRIMARY KEY,cliente_id int REFERENCES clientes,total numeric(12,2) CHECK(total>=0),status text,data date);
CREATE TABLE estoque(produto_id int PRIMARY KEY REFERENCES produtos,quantidade int CHECK(quantidade>=0));
CREATE TABLE itens_pedido(pedido_id int REFERENCES pedidos,produto_id int REFERENCES produtos,quantidade int CHECK(quantidade>0),PRIMARY KEY(pedido_id,produto_id));
CREATE TABLE pagamentos(id integer PRIMARY KEY,pedido_id int REFERENCES pedidos,valor numeric(12,2),metodo text);
INSERT INTO clientes SELECT n, 'Cliente fictício '||n,(ARRAY['Recife','Natal','Belém','Manaus','Curitiba','Fortaleza','Campinas','Salvador'])[1+n%8] FROM generate_series(1,10000) g(n);
INSERT INTO categorias SELECT n,'Categoria '||n FROM generate_series(1,12) g(n);
INSERT INTO fornecedores SELECT n,'Fornecedor '||n FROM generate_series(1,100) g(n);
INSERT INTO produtos SELECT n,'Produto '||n,(100+n%4000)/10.0,1+n%12,1+n%100 FROM generate_series(1,2000) g(n);
INSERT INTO estoque SELECT id,(id*13)%250 FROM produtos;
INSERT INTO pedidos SELECT n,1+n%10000,0,(ARRAY['Entregue','Enviado','Em preparo','Cancelado'])[1+n%4],DATE '2024-01-01'+(n%730) FROM generate_series(1,100000) g(n);
INSERT INTO itens_pedido SELECT n,1+n%2000,1+n%4 FROM generate_series(1,100000) g(n)
UNION ALL SELECT n,1+(n+137)%2000,1+n%3 FROM generate_series(1,100000) g(n);
UPDATE pedidos p SET total=s.total FROM (SELECT i.pedido_id,sum(i.quantidade*r.preco) AS total FROM itens_pedido i JOIN produtos r ON r.id=i.produto_id GROUP BY i.pedido_id) s WHERE s.pedido_id=p.id;
INSERT INTO pagamentos SELECT id,id,total,CASE WHEN id%2=0 THEN 'Pix' ELSE 'Cartão' END FROM pedidos WHERE status<>'Cancelado';
`;

export const practiceSQL =
  seeds["Loja virtual"] +
  `
INSERT INTO clientes VALUES (901,'Aurora',NULL),(902,'Nilo','Recife');
INSERT INTO pedidos VALUES (9001,901,19.50,'Novo');
`;
